const fs = require("node:fs/promises")
const syncFs = require("node:fs")
const path = require("node:path")
const { randomUUID } = require("node:crypto")
const { MediaError } = require("./errors")
const { planExport, validateOutput } = require("./format-plan")
const { ExportOutput, destination, key, stamp } = require("./export-output")
const { startExportProcess } = require("./export-process")
const { startProbe } = require("./probe")
const { EMPTY_CAPABILITIES } = require("./hw-accel")
const {
  durationBucket,
  elapsedBucket,
  fileSizeBucket,
  savingsBucket,
  localOperationLabel,
  localPresetLabel,
  localTargetMbLabel,
  localEncoderMode
} = require("../../utils/analytics-helpers")

const SILENT_PREPARE_ERRORS = new Set([
  "EXPORT_CANCELLED",
  "CANCELLED",
  "CLOSED",
  "EXPORT_BUSY",
  "REQUEST_INVALID",
  "FORBIDDEN"
])

const TERMINAL = new Set(["completed", "cancelled", "failed", "interrupted"])
const safeError = (error) => (
  error instanceof MediaError
    ? error
    : new MediaError(
      error?.code === "EEXIST"
        ? "OUTPUT_EXISTS"
        : error?.code === "ENOSPC"
          ? "OUTPUT_SPACE"
          : "EXPORT_FAILED"
    )
)

function defaultOutputFilename(sourceFilename, profile) {
  const stem = path.parse(sourceFilename || "media").name.slice(0, 120) || "media"
  if (profile.operation === "extractAudio") {
    return `${stem}-audio-${profile.streamIndex}.${profile.extension}`
  }
  const suffix = profile.suffix || profile.operation
  return `${stem}-${suffix}.${profile.extension}`
}

class LocalExport {
  constructor({
    getSource,
    validateSource,
    isInspecting,
    selectDestination,
    resolveFfmpeg,
    resolveProbe,
    storagePath,
    revealOutput,
    hardware = null,
    onTrack = null,
    onUpdate = () => {},
    runProcess = startExportProcess,
    runProbe = startProbe
  } = {}) {
    Object.assign(this, {
      getSource,
      validateSource,
      isInspecting,
      selectDestination,
      resolveFfmpeg,
      resolveProbe,
      revealOutput,
      hardware,
      onUpdate,
      runProcess,
      runProbe
    })
    this.onTrack = typeof onTrack === "function" ? onTrack : null
    this.output = new ExportOutput(storagePath)
    this.revision = 0
    this.plan = null
    this.job = null
    this.active = null
    this.preparing = null
    this.completed = null
    this.frozen = false
    this.ready = this.output
      .recover()
      .then((interrupted) => {
        if (interrupted) {
          this.job = {
            jobId: randomUUID(),
            state: "interrupted",
            progress: 0,
            etaSeconds: null,
            outputName: null,
            sourceBytes: null,
            outputBytes: null,
            error: "EXPORT_INTERRUPTED"
          }
          this.emit()
        }
      })
      .catch(() => {
        this.recoveryError = "EXPORT_CLEANUP"
        this.emit()
      })
  }

  get busy() {
    return Boolean(this.active || this.preparing)
  }

  snapshot() {
    return {
      revision: this.revision,
      preparing: Boolean(this.preparing),
      plan: this.plan?.summary || null,
      job: this.job ? { ...this.job } : null,
      recoveryError: this.recoveryError || null
    }
  }

  emit() {
    this.revision += 1
    this.onUpdate(this.snapshot())
  }

  update(values) {
    Object.assign(this.job, values)
    this.emit()
  }

  invalidatePlan() {
    this.plan = null
    this.preparing = null
    this.emit()
  }

  async getState() {
    await this.ready
    return this.snapshot()
  }

  async _capabilities(request, dryPlan) {
    if (!this.hardware || !this.resolveFfmpeg) return EMPTY_CAPABILITIES
    if (request?.preferHardware === false) return EMPTY_CAPABILITIES
    if (!dryPlan || ["copy", "two-pass", "palette"].includes(dryPlan.mode)) return EMPTY_CAPABILITIES
    if (dryPlan.container === "webm") return EMPTY_CAPABILITIES
    if (request?.operation === "audio" || request?.operation === "extractAudio") {
      if (process.platform !== "darwin" || !["m4a", "aac"].includes(dryPlan.container)) {
        return EMPTY_CAPABILITIES
      }
    } else if (!["convert", "compress"].includes(request?.operation)) {
      return EMPTY_CAPABILITIES
    }
    try {
      const ffmpeg = await this.resolveFfmpeg()
      if (!ffmpeg) return EMPTY_CAPABILITIES
      return await this.hardware.detect(ffmpeg)
    } catch {
      return EMPTY_CAPABILITIES
    }
  }

  async _requireFfmpeg() {
    const executable = await this.resolveFfmpeg?.()
    if (!executable || typeof executable !== "string") throw new MediaError("FFMPEG_MISSING")
    await fs.access(executable, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK)
      .catch(() => { throw new MediaError("FFMPEG_MISSING") })
    return executable
  }

  track(event, properties) {
    if (!this.onTrack) return
    try {
      this.onTrack(event, properties)
    } catch {
      /* telemetry never interrupts local media exports */
    }
  }

  async prepare(request) {
    if (this.frozen) throw new MediaError("CLOSED")
    if (this.busy || this.isInspecting()) throw new MediaError("EXPORT_BUSY")
    const source = this.getSource()
    // Validate request synchronously first so malformed payloads reject before reservation.
    let dryPlan
    try {
      dryPlan = planExport(source?.dto, request, EMPTY_CAPABILITIES)
    } catch (error) {
      const safe = safeError(error)
      if (!SILENT_PREPARE_ERRORS.has(safe.code)) {
        const op = localOperationLabel(request?.operation)
        if (op) {
          this.track("local_export_failed", {
            operation: op,
            export_preset: localPresetLabel(request),
            target_mb: localTargetMbLabel(request),
            hw_fallback: false,
            is_trimmed: Boolean(request?.trim),
            local_error_code: safe.code,
            progress_at_failure: 0
          })
        }
      }
      throw error
    }
    const reservation = {}
    this.preparing = reservation
    this.plan = null
    this.emit()
    const check = () => {
      if (this.frozen || this.preparing !== reservation) throw new MediaError("EXPORT_CANCELLED")
      if (source !== this.getSource()) throw new MediaError("SOURCE_CHANGED")
    }
    let activeProfile = dryPlan
    try {
      await this.ready
      check()
      if (this.recoveryError) {
        try {
          await this.output.recover()
          this.recoveryError = null
        } catch {
          throw new MediaError("EXPORT_CLEANUP")
        }
      }
      await this.validateSource(source)
      check()
      await this._requireFfmpeg()
      check()
      const capabilities = await this._capabilities(request, dryPlan)
      check()
      const profile = capabilities === EMPTY_CAPABILITIES
        ? dryPlan
        : planExport(source.dto, request, capabilities)
      activeProfile = profile
      const defaultName = defaultOutputFilename(source.dto.filename, profile)
      const defaultDirectory = source.identity?.realPath ? path.dirname(source.identity.realPath) : undefined
      const selected = await this.selectDestination({
        defaultName,
        defaultDirectory,
        extension: profile.extension
      })
      check()
      if (!selected) return { cancelled: true, plan: null }
      const target = await destination(selected, profile.extension)
      await this.validateSource(source)
      check()
      const publicProfile = Object.fromEntries(
        Object.entries(profile).filter(([name]) => name !== "buildPasses" && name !== "buildFallbackPasses")
      )
      const summary = {
        ...publicProfile,
        planId: randomUUID(),
        outputName: path.basename(target.final),
        expiresAt: Date.now() + 10 * 60 * 1000
      }
      this.plan = { source, target, profile, summary }
      return { cancelled: false, plan: summary }
    } catch (error) {
      const safe = safeError(error)
      if (!SILENT_PREPARE_ERRORS.has(safe.code)) {
        this.track("local_export_failed", {
          operation: localOperationLabel(activeProfile.operation),
          export_preset: localPresetLabel(activeProfile),
          target_mb: localTargetMbLabel(activeProfile),
          encoder_mode: localEncoderMode(activeProfile.mode),
          hw_fallback: false,
          is_trimmed: Boolean(activeProfile.trimmed),
          local_error_code: safe.code,
          progress_at_failure: 0
        })
      }
      throw error
    } finally {
      if (this.preparing === reservation) this.preparing = null
      this.emit()
    }
  }

  start(planId) {
    if (this.frozen) throw new MediaError("CLOSED")
    if (this.busy || this.isInspecting()) throw new MediaError("EXPORT_BUSY")
    const plan = this.plan
    if (!plan || plan.summary.planId !== planId || Date.now() >= plan.summary.expiresAt || plan.source !== this.getSource()) {
      throw new MediaError("PLAN_EXPIRED")
    }
    this.plan = null
    const active = {
      cancelled: false,
      process: null,
      published: false,
      hwFallback: false,
      startedAt: Date.now(),
      done: null
    }
    this.active = active
    this.job = {
      jobId: randomUUID(),
      sourceId: plan.profile.sourceId,
      operation: plan.profile.operation,
      preset: plan.profile.preset || plan.profile.format || null,
      targetMb: plan.profile.targetMb ?? null,
      mode: plan.profile.mode || null,
      trimmed: Boolean(plan.profile.trimmed),
      streamIndex: plan.profile.streamIndex,
      outputName: plan.summary.outputName,
      sourceBytes: plan.source.dto.bytes ?? null,
      outputBytes: null,
      etaSeconds: null,
      state: "reserved",
      progress: 0,
      error: null,
      cleanupWarning: false
    }
    this.emit()
    this.track("local_export_started", {
      operation: localOperationLabel(plan.profile.operation),
      export_preset: localPresetLabel(plan.profile),
      target_mb: localTargetMbLabel(plan.profile),
      encoder_mode: localEncoderMode(plan.profile.mode),
      is_trimmed: Boolean(plan.profile.trimmed),
      is_muted: Boolean(plan.profile.muted),
      source_size_bucket: fileSizeBucket(plan.source.dto.bytes),
      duration_bucket: durationBucket(plan.profile.duration)
    })
    active.done = new Promise((resolve) => setImmediate(resolve)).then(() => this.execute(active, plan))
    return this.snapshot()
  }

  async exportNow(request) {
    const prepared = await this.prepare(request)
    if (prepared.cancelled || !prepared.plan) {
      return { cancelled: true, snapshot: this.snapshot() }
    }
    return { cancelled: false, snapshot: this.start(prepared.plan.planId) }
  }

  async execute(active, plan) {
    let input
    let owned
    let terminal = "failed"
    let errorCode = null
    const check = () => {
      if (active.cancelled || this.frozen) throw new MediaError("EXPORT_CANCELLED")
    }
    const supervise = async (proc) => {
      active.process = proc
      try {
        return await proc.result
      } catch (error) {
        if (!proc.ended) {
          this.update({ state: "stopping", error: "EXPORT_STUCK" })
          await proc.closed
        }
        throw error
      } finally {
        active.process = null
      }
    }
    const openVerifiedInput = async () => {
      await input?.close().catch(() => {})
      input = await fs.open(plan.source.identity.realPath, "r")
      const stat = await input.stat({ bigint: true })
      if ([stat.dev, stat.ino, stat.size, stat.mtimeNs].join(":") !== plan.source.identity.stamp) {
        throw new MediaError("SOURCE_CHANGED")
      }
      return input
    }
    const verifyAndOperatePartial = async (action) => {
      const lstat = await fs.lstat(owned.partial, { bigint: true })
      if (!lstat.isFile() || lstat.isSymbolicLink() || key(lstat) !== owned.fileKey) {
        throw new MediaError("OUTPUT_INVALID")
      }
      const handle = await fs.open(owned.partial, "r+")
      try {
        const stat = await handle.stat({ bigint: true })
        if (!stat.isFile() || key(stat) !== owned.fileKey) {
          throw new MediaError("OUTPUT_INVALID")
        }
        return await action(handle, stat)
      } finally {
        await handle.close()
      }
    }

    try {
      await this.ready
      check()
      await this.validateSource(plan.source)
      check()
      await openVerifiedInput()
      check()
      const executable = await this._requireFfmpeg()
      const probe = await this.resolveProbe()
      check()
      const created = await this.output.create(plan.target)
      owned = created.record
      // Close the initial handle immediately so FFmpeg writes directly to
      // owned.partial by path without Windows sharing conflicts and so
      // -movflags +faststart reopens owned.partial instead of fd:0.
      await created.handle.close()
      check()

      const startedAt = Date.now()
      this.update({ state: "running" })

      const runPasses = async (passes) => {
        let completedWeight = 0
        for (const [index, pass] of passes.entries()) {
          check()
          if (index > 0) {
            await this.validateSource(plan.source)
            check()
            // Fresh open-file description per pass so fd:0 always starts at offset 0.
            await openVerifiedInput()
          }
          const span = 98 * (pass.weight || 1)
          const offset = 98 * completedWeight
          await supervise(
            this.runProcess(executable, pass.args, {
              inputFd: input.fd,
              outputFd: "ignore",
              outputPath: pass.writesOutput ? owned.partial : null,
              cwd: owned.directory,
              onProgress: (seconds) => {
                if (this.active !== active || this.job.state !== "running") return
                const duration = Math.max(0.1, plan.profile.duration || 0.1)
                const passRatio = Math.min(1, Math.max(0, seconds / duration))
                const totalRatio = Math.min(0.995, completedWeight + passRatio * (pass.weight || 1))
                const nextProgress = Math.min(98, Math.max(this.job.progress, Math.floor(offset + passRatio * span)))
                const elapsedMs = Date.now() - startedAt
                // Kap ETA stability gate: wait for 2s of media or 15s of wall time.
                const stable = seconds >= 2 || completedWeight > 0 || elapsedMs >= 15000
                const etaSeconds = stable && totalRatio > 0.01
                  ? Math.max(1, Math.round(((elapsedMs / totalRatio) * (1 - totalRatio)) / 1000))
                  : null
                if (nextProgress !== this.job.progress || etaSeconds !== this.job.etaSeconds) {
                  this.update({ progress: nextProgress, etaSeconds })
                }
              }
            })
          )
          completedWeight += pass.weight || 1
        }
      }

      // Run 2-pass log I/O relative to `cwd: owned.directory` ("pass") so
      // libx264's 260-wchar MAX_PATH stack buffer on Windows never overflows
      // inside deep OneDrive or nested folders.
      const passContext = {
        passLogPrefix: "pass",
        outputPath: owned.partial
      }
      const primaryPasses = plan.profile.buildPasses(passContext)
      try {
        await runPasses(primaryPasses)
      } catch (error) {
        const canFallback = Boolean(
          plan.profile.buildFallbackPasses &&
          !active.cancelled &&
          !this.frozen &&
          error instanceof MediaError &&
          error.code === "EXPORT_FAILED"
        )
        if (!canFallback) throw error
        active.hwFallback = true
        await this.validateSource(plan.source)
        check()
        await openVerifiedInput()
        await verifyAndOperatePartial((handle) => handle.truncate(0))
        this.update({ mode: "software", progress: 0, etaSeconds: null })
        await runPasses(plan.profile.buildFallbackPasses(passContext))
      }

      check()
      const finalBytes = await verifyAndOperatePartial(async (handle, stat) => {
        await handle.sync()
        return Number(stat.size)
      })
      this.update({ state: "validating", progress: 99, etaSeconds: null })
      const metadata = await supervise(this.runProbe(probe, owned.partial))
      check()
      await this.validateSource(plan.source)
      validateOutput(plan.profile, metadata, finalBytes)
      await input.close()
      input = null
      check()

      // Publication is the cancellation commit point. Once entered, cancel
      // cannot report cancellation while the atomic link may have succeeded.
      this.update({ state: "publishing", outputBytes: finalBytes })
      const published = await this.output.publish(owned)
      active.published = true
      this.completed = {
        jobId: this.job.jobId,
        path: owned.final,
        fileKey: published?.fileKey || owned.fileKey,
        stamp: published?.stamp || null,
        operation: localOperationLabel(plan.profile.operation),
        exportPreset: localPresetLabel(plan.profile)
      }
      terminal = "completed"
    } catch (error) {
      const safe = safeError(error)
      terminal = active.cancelled || safe.code === "EXPORT_CANCELLED" || safe.code === "CANCELLED" ? "cancelled" : "failed"
      errorCode = terminal === "cancelled" ? null : safe.code
    } finally {
      await input?.close().catch(() => {})
      let cleanupWarning = false
      if (owned) {
        try {
          await this.output.clean(owned)
        } catch {
          cleanupWarning = true
          this.recoveryError = "EXPORT_CLEANUP"
        }
      } else {
        try {
          await this.output.recover()
        } catch {
          cleanupWarning = true
          this.recoveryError = "EXPORT_CLEANUP"
        }
      }
      const progressAtEnd = this.job.progress
      const effectiveMode = this.job.mode || plan.profile.mode
      const outputBytes = this.job.outputBytes
      const elapsed = elapsedBucket(Date.now() - active.startedAt)
      this.active = null
      this.update({
        state: terminal,
        progress: terminal === "completed" ? 100 : progressAtEnd,
        etaSeconds: null,
        error: errorCode,
        cleanupWarning
      })

      const common = {
        operation: localOperationLabel(plan.profile.operation),
        export_preset: localPresetLabel(plan.profile),
        target_mb: localTargetMbLabel(plan.profile),
        encoder_mode: localEncoderMode(effectiveMode),
        is_trimmed: Boolean(plan.profile.trimmed)
      }
      if (terminal === "completed") {
        const sourceBytes = plan.source.dto.bytes
        this.track("local_export_completed", {
          ...common,
          hw_fallback: Boolean(active.hwFallback),
          is_muted: Boolean(plan.profile.muted),
          source_size_bucket: fileSizeBucket(sourceBytes),
          output_size_bucket: fileSizeBucket(outputBytes),
          savings_bucket: savingsBucket(sourceBytes, outputBytes),
          duration_bucket: durationBucket(plan.profile.duration),
          elapsed_bucket: elapsed
        })
      } else if (terminal === "cancelled") {
        if (!this.frozen) {
          this.track("local_export_cancelled", {
            ...common,
            progress_at_cancel: Math.round(progressAtEnd || 0),
            elapsed_bucket: elapsed
          })
        }
      } else {
        this.track("local_export_failed", {
          ...common,
          hw_fallback: Boolean(active.hwFallback),
          local_error_code: errorCode || "EXPORT_FAILED",
          progress_at_failure: Math.round(progressAtEnd || 0),
          elapsed_bucket: elapsed
        })
      }
    }
  }

  cancel(jobId) {
    if (!this.job || this.job.jobId !== jobId) throw new MediaError("JOB_UNKNOWN")
    if (!this.active || this.active.cancelled || TERMINAL.has(this.job.state) || this.job.state === "publishing") {
      return this.snapshot()
    }
    this.active.cancelled = true
    this.active.process?.cancel()
    this.update({ state: "stopping", etaSeconds: null })
    return this.snapshot()
  }

  async drain() {
    this.invalidatePlan()
    if (!this.active) {
      await this.ready
      if (this.recoveryError) {
        try {
          await this.output.recover()
          this.recoveryError = null
          this.emit()
        } catch {
          /* no live writer: retain the ledger/warning for next startup */
        }
      }
      return
    }
    const active = this.active
    this.cancel(this.job.jobId)
    let timer
    try {
      await Promise.race([
        active.done,
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new MediaError("EXPORT_STUCK")), 5000)
        })
      ])
    } finally {
      clearTimeout(timer)
    }
  }

  freeze() {
    this.frozen = true
    this.invalidatePlan()
  }

  async reveal(jobId) {
    if (!this.completed || this.completed.jobId !== jobId) throw new MediaError("JOB_UNKNOWN")
    const stat = await fs.lstat(this.completed.path, { bigint: true })
    const unchanged = this.completed.stamp
      ? stamp(stat) === this.completed.stamp
      : `${stat.dev}:${stat.ino}` === this.completed.fileKey
    if (!stat.isFile() || !unchanged) {
      throw new MediaError("OUTPUT_CHANGED")
    }
    await this.revealOutput(this.completed.path)
    this.track("local_export_output_action", {
      output_action: "reveal",
      operation: this.completed.operation,
      export_preset: this.completed.exportPreset
    })
    return { revealed: true }
  }

  noteDragOut(jobId) {
    if (!this.completed || this.completed.jobId !== jobId) return
    this.track("local_export_output_action", {
      output_action: "drag_out",
      operation: this.completed.operation,
      export_preset: this.completed.exportPreset
    })
  }

  // Synchronous path verification for Electron webContents.startDrag during a
  // DOM dragstart gesture (Kap export.ts pattern).
  dragFile(jobId) {
    if (!this.completed || this.completed.jobId !== jobId) return null
    try {
      const stat = syncFs.lstatSync(this.completed.path, { bigint: true })
      const unchanged = this.completed.stamp
        ? stamp(stat) === this.completed.stamp
        : `${stat.dev}:${stat.ino}` === this.completed.fileKey
      if (!stat.isFile() || !unchanged) return null
      return this.completed.path
    } catch {
      return null
    }
  }
}

module.exports = { LocalExport, defaultOutputFilename }
