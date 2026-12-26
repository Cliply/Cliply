const fs = require("node:fs/promises")
const path = require("node:path")
const { randomUUID } = require("node:crypto")
const { resolveFfprobe } = require("./local-media/paths")
const { startProbe } = require("./local-media/probe")
const { MediaPreview } = require("./local-media/preview")
const { MediaError } = require("./local-media/errors")
const { LocalExport } = require("./local-media/export")
const { isLocalAbsolutePath } = require("./local-media/export-output")
const { primaryVideoStream, primaryAudioStream } = require("./local-media/media-rules")
const { HardwareAccelerator } = require("./local-media/hw-accel")

// Excludes ctimeNs because macOS Finder / NSOpenPanel / Spotlight routinely write
// extended attributes (com.apple.lastuseddate#PS, com.apple.macl) onto recently
// opened files, updating ctimeNs even when zero file bytes changed.
const fileStamp = (stat) => [stat.dev, stat.ino, stat.size, stat.mtimeNs].join(":")

async function identify(sourcePath) {
  try {
    if (!isLocalAbsolutePath(sourcePath)) {
      throw new Error()
    }
    const realPath = await fs.realpath(sourcePath)
    if (!isLocalAbsolutePath(realPath)) throw new Error()
    const stat = await fs.stat(realPath, { bigint: true })
    if (!stat.isFile()) throw new Error()
    return {
      realPath,
      // A bounded change detector, not a hash or a claim of tamper resistance.
      stamp: fileStamp(stat),
      bytes: stat.size <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(stat.size) : null
    }
  } catch {
    throw new MediaError("SOURCE_INVALID")
  }
}

async function assertUnchanged(source) {
  try {
    const now = await identify(source.selectedPath)
    if (now.realPath !== source.identity.realPath || now.stamp !== source.identity.stamp) {
      throw new Error()
    }
  } catch {
    throw new MediaError("SOURCE_CHANGED")
  }
}

function buildCapabilities(dto) {
  const hasDuration = Number.isFinite(dto.duration) && dto.duration > 0
  const video = primaryVideoStream(dto)
  const audio = primaryAudioStream(dto)
  const available = { status: "available", reason: null, message: null }
  const noDuration = {
    status: "unavailable",
    reason: "FORMAT_DURATION_UNKNOWN",
    message: "This file has an unknown duration."
  }
  const noVideo = {
    status: "unavailable",
    reason: "VIDEO_REQUIRED",
    message: "This operation requires a video track."
  }
  const noAudio = {
    status: "unavailable",
    reason: "AUDIO_UNSUPPORTED",
    message: "This file has no audio track."
  }
  const videoCap = !video ? noVideo : !hasDuration ? noDuration : available
  const audioCap = !audio
    ? noAudio
    : hasDuration || (Number.isFinite(audio.duration) && audio.duration > 0)
      ? available
      : noDuration

  return {
    probe: { ...available },
    nativePreview: {
      status: "unchecked",
      reason: "PREVIEW_NOT_TESTED",
      message: "Native preview has not been tested for this source."
    },
    convert: { ...videoCap },
    compress: { ...videoCap },
    audio: { ...audioCap },
    extractAudio: { ...audioCap },
    gif: { ...videoCap }
  }
}

class LocalMediaService {
  constructor({
    selectFile,
    resolveDownloadFile = null,
    resolveProbe = resolveFfprobe,
    runProbe = startProbe,
    hardware = new HardwareAccelerator(),
    exportOptions = {}
  } = {}) {
    this.selectFile = selectFile
    this.resolveDownloadFile = resolveDownloadFile
    this.resolveProbe = resolveProbe
    this.runProbe = runProbe
    this.hardware = hardware
    this.source = null
    this.sourceError = null
    this.pending = null
    this.frozen = false
    this.exports = new LocalExport({
      hardware,
      ...exportOptions,
      getSource: () => this.source,
      validateSource: assertUnchanged,
      isInspecting: () => Boolean(this.pending),
      resolveProbe
    })
    this.preview = new MediaPreview({
      getSource: () => this.source,
      validate: assertUnchanged,
      invalidate: () => {
        this.source = null
        this.sourceError = new MediaError("SOURCE_CHANGED")
      }
    })
  }

  open() {
    return this._openWithSelector(() => this.selectFile())
  }

  // Only reachable via preload's webUtils.getPathForFile(file) on a genuine
  // Chromium drag-and-drop File object, or verified completed download lookup.
  async openDropped(droppedPath) {
    if (!droppedPath || typeof droppedPath !== "string") {
      throw new MediaError("SOURCE_INVALID")
    }
    // Guard against an outbound OS file drag of the just-exported output being
    // accidentally released over the Cliply window while a source is open.
    if (this.source && this.exports.completed?.path) {
      const resolved = await fs.realpath(droppedPath).catch(() => null)
      if (resolved && resolved === this.exports.completed.path) {
        const stat = await fs.lstat(resolved, { bigint: true }).catch(() => null)
        const sameStamp =
          stat &&
          (this.exports.completed.stamp
            ? fileStamp(stat) === this.exports.completed.stamp
            : `${stat.dev}:${stat.ino}` === this.exports.completed.fileKey)
        if (sameStamp) {
          return { cancelled: true, source: this.source.dto }
        }
      }
    }
    return this._openWithSelector(async () => droppedPath)
  }

  openDownload(downloadId) {
    if (!this.resolveDownloadFile) {
      return Promise.reject(new MediaError("DOWNLOAD_FILE_MISSING"))
    }
    if (typeof downloadId !== "string" || !downloadId.trim() || downloadId.length > 200) {
      return Promise.reject(new MediaError("REQUEST_INVALID"))
    }
    return this._openWithSelector(() => this.resolveDownloadFile(downloadId))
  }

  _openWithSelector(choosePath) {
    if (this.frozen) return Promise.reject(new MediaError("CLOSED"))
    if (this.exports.busy) return Promise.reject(new MediaError("EXPORT_BUSY"))
    if (this.pending) return Promise.reject(new MediaError("BUSY"))
    this.sourceError = null
    this.exports.invalidatePlan()
    const job = { cancelled: false, process: null, done: null }
    this.pending = job
    job.done = this._probeSelected(job, choosePath).finally(() => {
      if (job.process && !job.process.ended) {
        // A failed kill must not free the one-probe slot.
        job.process.closed.then(() => {
          if (this.pending === job) this.pending = null
        })
      } else if (this.pending === job) {
        this.pending = null
      }
    })
    return job.done
  }

  async _probeSelected(job, choosePath) {
    const checkCancelled = () => {
      if (job.cancelled || this.frozen) throw new MediaError("CANCELLED")
    }
    const executable = await this.resolveProbe()
    checkCancelled()
    const selectedPath = await choosePath()
    checkCancelled()
    if (!selectedPath) return { cancelled: true, source: null }
    const identity = await identify(selectedPath)
    checkCancelled()
    const source = { selectedPath, identity }
    await assertUnchanged(source)
    checkCancelled()
    job.process = this.runProbe(executable, identity.realPath)
    const metadata = await job.process.result
    checkCancelled()
    await assertUnchanged(source)
    checkCancelled()
    const dto = {
      schemaVersion: 1,
      sourceId: randomUUID(),
      filename: path.basename(selectedPath).slice(0, 512),
      bytes: identity.bytes,
      ...metadata,
      capabilities: null
    }
    dto.capabilities = buildCapabilities(dto)
    source.dto = dto
    this.preview.revoke()
    this.source = source
    this.sourceError = null
    return { cancelled: false, source: source.dto }
  }

  async getState() {
    const source = this.source
    if (!source && this.sourceError) {
      const error = this.sourceError
      this.sourceError = null
      throw error
    }
    if (!source) return { source: null, busy: Boolean(this.pending) }
    try {
      await assertUnchanged(source)
    } catch (error) {
      if (this.source === source) {
        this.source = null
        this.preview.revoke()
      }
      throw error
    }
    // A close/replacement during the stat must never resurrect an old DTO.
    if (this.source !== source) return { source: null, busy: Boolean(this.pending) }
    return { source: source.dto, busy: Boolean(this.pending) }
  }

  async close() {
    await this.exports.drain()
    this.preview.revoke()
    this.source = null
    this.sourceError = null
    const job = this.pending
    if (job) {
      job.cancelled = true
      if (!job.process) return { closed: true }
      job.process.cancel()
      await job.done.catch(() => {})
      if (job.process && !job.process.ended) throw new MediaError("PROBE_STUCK")
    }
    return { closed: true }
  }

  freeze() {
    this.exports.freeze()
    this.preview.revoke()
    this.frozen = true
  }

  shutdown() {
    this.freeze()
    return this.close()
  }
}

module.exports = { LocalMediaService, identify, assertUnchanged, buildCapabilities, fileStamp }
