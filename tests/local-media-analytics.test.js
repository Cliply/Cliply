const fs = require("node:fs/promises")
const syncFs = require("node:fs")
const os = require("node:os")
const path = require("node:path")

const { LocalMediaService } = require("../src/main/services/local-media")
const { MediaError } = require("../src/main/services/local-media/errors")
const { registerLocalMedia, DRAG_CHANNEL } = require("../src/main/ipc/local-media")
const { Analytics: RealAnalytics } = require("../src/main/services/analytics")

const finished = (value) => ({
  result: Promise.resolve(value),
  closed: Promise.resolve(),
  ended: true,
  cancel: jest.fn()
})

describe("local media formatter analytics", () => {
  let directory
  let videoPath
  let outputPath
  let warn
  let sent
  let analytics

  beforeEach(async () => {
    warn = jest.spyOn(console, "warn").mockImplementation(() => {})
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "cliply-local-analytics-"))
    videoPath = path.join(directory, "My Private Holiday Video.mp4")
    outputPath = path.join(directory, "My Private Holiday Video-10mb.mp4")
    await fs.writeFile(videoPath, Buffer.alloc(4096, 1))

    sent = []
    analytics = new RealAnalytics({
      settingsStore: {
        isAnalyticsEnabled: async () => true,
        getInstallId: async () => "11111111-2222-3333-4444-555555555555",
        setAnalyticsEnabled: async () => ({ success: true })
      },
      createClient: () => ({
        capture: (message) => sent.push(message),
        flush: async () => {}
      }),
      forceEnabled: true
    })
    await analytics.init()
    warn.mockClear()
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await fs.rm(directory, { recursive: true, force: true })
  })

  const probedVideo = () => ({
    formatNames: ["mov", "mp4"],
    duration: 45,
    chapterCount: 0,
    streams: [
      {
        index: 0,
        type: "video",
        codec: "h264",
        width: 1920,
        height: 1080,
        pixelFormat: "yuv420p",
        avgFrameRate: "30/1",
        realFrameRate: "30/1"
      },
      {
        index: 1,
        type: "audio",
        codec: "aac",
        sampleRate: 48000,
        channels: 2,
        duration: 45
      }
    ]
  })

  function buildService(overrides = {}) {
    return new LocalMediaService({
      selectFile: async () => videoPath,
      resolveDownloadFile: async () => videoPath,
      resolveProbe: async () => process.execPath,
      runProbe: jest.fn(() => finished(probedVideo())),
      hardware: {
        detect: async () => ({
          videoEncoders: {
            h264: "h264_videotoolbox",
            hevc: "hevc_videotoolbox"
          },
          audioEncoders: { aac: "aac_at" },
          vaapiDevice: null
        })
      },
      onTrack: (event, properties) => analytics.capture(event, properties),
      ...overrides,
      exportOptions: {
        storagePath: path.join(directory, "state"),
        selectDestination: async ({ extension }) =>
          path.join(directory, `My Private Holiday Video-out.${extension}`),
        resolveFfmpeg: async () => process.execPath,
        revealOutput: jest.fn(),
        runProcess: jest.fn((_exe, _args, { outputPath: partialPath, onProgress }) => {
          if (partialPath) syncFs.writeFileSync(partialPath, Buffer.alloc(1024, 2))
          onProgress(20)
          return finished()
        }),
        runProbe: jest.fn(() => finished(probedVideo())),
        ...(overrides.exportOptions || {})
      }
    })
  }

  function assertZeroPii() {
    const serialized = JSON.stringify(sent)
    expect(serialized).not.toContain("Holiday")
    expect(serialized).not.toContain(directory)
    expect(serialized).not.toContain(".mp4")
    expect(warn).not.toHaveBeenCalled()
  }

  it("records picker, drop, and download_bridge opens without leaking filenames or paths", async () => {
    const service = buildService()

    await service.open()
    await service.openDropped(videoPath)
    await service.openDownload("dl-123")

    expect(sent.map((m) => [m.event, m.properties.entrypoint])).toEqual([
      ["local_media_opened", "picker"],
      ["local_media_opened", "drop"],
      ["local_media_opened", "download_bridge"]
    ])
    expect(sent[0].properties).toMatchObject({
      entrypoint: "picker",
      media_type: "video",
      duration_bucket: "<1 min",
      source_size_bucket: "<5 MB"
    })
    assertZeroPii()
  })

  it("stays silent on a cancelled file dialog and records local_media_open_failed on probe failures", async () => {
    const cancelledService = buildService({ selectFile: async () => null })
    await expect(cancelledService.open()).resolves.toEqual({
      cancelled: true,
      source: null
    })
    expect(sent).toHaveLength(0)

    const failingService = buildService({
      runProbe: () => ({
        result: Promise.reject(new MediaError("PROBE_FAILED")),
        closed: Promise.resolve(),
        ended: true,
        cancel: jest.fn()
      })
    })
    await expect(failingService.openDropped(videoPath)).rejects.toMatchObject({
      code: "PROBE_FAILED"
    })

    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      event: "local_media_open_failed",
      properties: {
        entrypoint: "drop",
        local_error_code: "PROBE_FAILED"
      }
    })
    assertZeroPii()
  })

  it("records export start, completion, reveal, and native drag_out through the real validator", async () => {
    const handlers = new Map()
    let dragHandler = null
    const fakeIpc = {
      handle: (ch, fn) => handlers.set(ch, fn),
      removeHandler: (ch) => handlers.delete(ch),
      on: (ch, fn) => {
        if (ch === DRAG_CHANNEL) dragHandler = fn
      },
      removeListener: jest.fn()
    }
    const startDrag = jest.fn()
    const mainFrame = { url: "http://localhost:5173/" }
    const win = {
      isDestroyed: () => false,
      webContents: { mainFrame, startDrag, getURL: () => "http://localhost:5173/" }
    }

    const service = buildService({
      exportOptions: {
        runProbe: jest.fn(() =>
          finished({
            formatNames: ["mov", "mp4"],
            duration: 20,
            chapterCount: 0,
            streams: [{ ...probedVideo().streams[0], duration: 20 }]
          })
        )
      }
    })
    registerLocalMedia({
      ipcMain: fakeIpc,
      service,
      getWindow: () => win,
      getDragIcon: () => ({ isEmpty: () => false }),
      isDevelopment: true
    })

    const opened = await service.open()
    sent.length = 0

    const prepared = await service.exports.prepare({
      operation: "compress",
      sourceId: opened.source.sourceId,
      targetMb: 10,
      trim: { start: 5, end: 25 },
      mute: true
    })
    const started = service.exports.start(prepared.plan.planId)
    await service.exports.active.done

    await service.exports.reveal(started.job.jobId)
    dragHandler({ sender: win.webContents, senderFrame: mainFrame }, started.job.jobId)

    expect(startDrag).toHaveBeenCalledTimes(1)
    expect(sent.map((m) => m.event)).toEqual([
      "local_export_started",
      "local_export_completed",
      "local_export_output_action",
      "local_export_output_action"
    ])
    expect(sent[0].properties).toMatchObject({
      operation: "compress",
      export_preset: "10mb",
      target_mb: "10mb",
      encoder_mode: "two_pass",
      is_trimmed: true,
      is_muted: true,
      source_size_bucket: "<5 MB",
      duration_bucket: "<1 min"
    })
    expect(sent[1].properties).toMatchObject({
      operation: "compress",
      export_preset: "10mb",
      target_mb: "10mb",
      encoder_mode: "two_pass",
      hw_fallback: false,
      is_trimmed: true,
      is_muted: true,
      source_size_bucket: "<5 MB",
      output_size_bucket: "<5 MB",
      savings_bucket: "60-80%",
      duration_bucket: "<1 min",
      elapsed_bucket: "<5s"
    })
    expect(sent[2].properties).toMatchObject({
      output_action: "reveal",
      operation: "compress",
      export_preset: "10mb"
    })
    expect(sent[3].properties).toMatchObject({
      output_action: "drag_out",
      operation: "compress",
      export_preset: "10mb"
    })
    assertZeroPii()
  })

  it("tracks GPU-to-CPU hardware fallback on local_export_completed", async () => {
    let calls = 0
    const service = buildService({
      exportOptions: {
        runProcess: jest.fn((_exe, _args, { outputPath: partialPath, onProgress }) => {
          calls += 1
          if (calls === 1) {
            return {
              result: Promise.reject(new MediaError("EXPORT_FAILED")),
              closed: Promise.resolve(),
              ended: true,
              cancel: jest.fn()
            }
          }
          if (partialPath) syncFs.writeFileSync(partialPath, Buffer.alloc(2048, 3))
          onProgress(10)
          return finished()
        })
      }
    })

    const opened = await service.open()
    sent.length = 0

    const prepared = await service.exports.prepare({
      operation: "convert",
      sourceId: opened.source.sourceId,
      preset: "hevc"
    })
    service.exports.start(prepared.plan.planId)
    await service.exports.active.done

    expect(sent[0].properties.encoder_mode).toBe("hardware")
    expect(sent[1]).toMatchObject({
      event: "local_export_completed",
      properties: {
        operation: "convert",
        export_preset: "hevc",
        encoder_mode: "software",
        hw_fallback: true
      }
    })
    assertZeroPii()
  })

  it("records user cancel and suppresses cancel telemetry on app shutdown freeze", async () => {
    const makeBlockingProcess = () => {
      let rejectResult
      return {
        ended: true,
        closed: Promise.resolve(),
        result: new Promise((_resolve, reject) => {
          rejectResult = reject
        }),
        cancel: jest.fn(() => rejectResult(new MediaError("EXPORT_CANCELLED")))
      }
    }

    const userCancelService = buildService({
      exportOptions: { runProcess: () => makeBlockingProcess() }
    })
    const opened = await userCancelService.open()
    sent.length = 0

    const prepared = await userCancelService.exports.prepare({
      operation: "audio",
      sourceId: opened.source.sourceId,
      format: "mp3"
    })
    const snap = userCancelService.exports.start(prepared.plan.planId)
    while (userCancelService.exports.job.state !== "running") {
      await new Promise(setImmediate)
    }
    const activeDone = userCancelService.exports.active.done
    userCancelService.exports.cancel(snap.job.jobId)
    await activeDone

    expect(sent.map((m) => m.event)).toEqual([
      "local_export_started",
      "local_export_cancelled"
    ])
    expect(sent[1].properties).toMatchObject({
      operation: "audio",
      export_preset: "mp3",
      is_trimmed: false,
      progress_at_cancel: 0
    })

    // Now verify app shutdown (shutdown() -> freeze() -> close()) does NOT emit local_export_cancelled
    const quitService = buildService({
      exportOptions: { runProcess: () => makeBlockingProcess() }
    })
    const openedQuit = await quitService.open()
    sent.length = 0

    const quitPrepared = await quitService.exports.prepare({
      operation: "gif",
      sourceId: openedQuit.source.sourceId,
      preset: "crisp"
    })
    quitService.exports.start(quitPrepared.plan.planId)
    while (quitService.exports.job.state !== "running") {
      await new Promise(setImmediate)
    }
    await quitService.shutdown()

    expect(sent.map((m) => m.event)).toEqual(["local_export_started"])
    assertZeroPii()
  })

  it("records prepare validation blocks like GIF_TOO_LONG on local_export_failed", async () => {
    const longVideo = { ...probedVideo(), duration: 240 }
    const service = buildService({
      runProbe: jest.fn(() => finished(longVideo))
    })
    const opened = await service.open()
    sent.length = 0

    await expect(
      service.exports.prepare({
        operation: "gif",
        sourceId: opened.source.sourceId,
        preset: "hd"
      })
    ).rejects.toMatchObject({ code: "GIF_TOO_LONG" })

    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      event: "local_export_failed",
      properties: {
        operation: "gif",
        export_preset: "hd",
        local_error_code: "GIF_TOO_LONG",
        progress_at_failure: 0
      }
    })
    assertZeroPii()
  })

  it("maps custom compress targetMb values into closed custom_mb vocabulary without leaking raw numbers", async () => {
    const service = buildService()
    const opened = await service.open()
    sent.length = 0

    const result = await service.exports.exportNow({
      operation: "compress",
      sourceId: opened.source.sourceId,
      targetMb: 16
    })
    expect(result.cancelled).toBe(false)

    while (service.exports.job.state !== "completed") {
      await new Promise(setImmediate)
    }

    expect(sent.map((m) => m.event)).toEqual([
      "local_export_started",
      "local_export_completed"
    ])
    expect(sent[0].properties).toMatchObject({
      operation: "compress",
      export_preset: "custom_mb",
      target_mb: "custom_mb"
    })
    expect(sent[1].properties).toMatchObject({
      operation: "compress",
      export_preset: "custom_mb",
      target_mb: "custom_mb"
    })

    // Auto quality tier ("max") maps cleanly into closed vocabulary too
    const maxService = buildService({
      exportOptions: {
        selectDestination: async ({ extension }) =>
          path.join(directory, `My Private Holiday Video-max.${extension}`)
      }
    })
    const maxOpened = await maxService.open()
    sent.length = 0
    await maxService.exports.exportNow({
      operation: "compress",
      sourceId: maxOpened.source.sourceId,
      targetMb: null,
      quality: "max"
    })
    while (maxService.exports.job.state !== "completed") {
      await new Promise(setImmediate)
    }
    expect(sent[0].properties).toMatchObject({
      operation: "compress",
      export_preset: "max",
      target_mb: "max"
    })
    assertZeroPii()
  })
})
