const fs = require("node:fs/promises")
const syncFs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { LocalExport } = require("../src/main/services/local-media/export")
const { LocalMediaService, identify, assertUnchanged } = require("../src/main/services/local-media")
const { planExport, validateOutput } = require("../src/main/services/local-media/format-plan")
const { ExportOutput, destination, isLocalAbsolutePath } = require("../src/main/services/local-media/export-output")
const { MediaError } = require("../src/main/services/local-media/errors")

let directory, source, controller, options, events, selected, metadata
const finished = (value) => ({ result: Promise.resolve(value), closed: Promise.resolve(), ended: true, cancel: jest.fn() })
const request = () => ({ sourceId: "11111111-1111-4111-8111-111111111111", operation: "extractAudio", streamIndex: 7 })

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "cliply-export-test-"))
  const file = path.join(directory, "source.wav")
  await fs.writeFile(file, "original source")
  source = {
    selectedPath: file,
    identity: await identify(file),
    dto: {
      sourceId: "11111111-1111-4111-8111-111111111111",
      filename: "source.wav",
      bytes: 15,
      formatNames: ["wav"],
      duration: 2,
      streams: [
        { index: 3, type: "video", codec: "h264", width: 1280, height: 720, pixelFormat: "yuv420p" },
        { index: 7, type: "audio", codec: "pcm_s16le", sampleRate: 44100, channels: 1, language: "rus", title: "Alternate", duration: 2 }
      ]
    }
  }
  metadata = { streams: [{ ...source.dto.streams[1], index: 0 }], formatNames: ["wav"], duration: 2, chapterCount: 0 }
  selected = path.join(directory, "audio.wav")
  events = []
  options = {
    getSource: () => source,
    validateSource: assertUnchanged,
    isInspecting: () => false,
    storagePath: path.join(directory, "state"),
    selectDestination: jest.fn(async () => selected),
    resolveFfmpeg: async () => process.execPath,
    resolveProbe: async () => process.execPath,
    revealOutput: jest.fn(),
    onUpdate: (state) => events.push(state),
    runProcess: jest.fn((_exe, _args, { outputFd, outputPath, onProgress }) => {
      expect(outputFd).toBe("ignore")
      if (outputPath) syncFs.writeFileSync(outputPath, "audio bytes")
      onProgress(1)
      return finished()
    }),
    runProbe: jest.fn(() => finished(metadata))
  }
  controller = new LocalExport(options)
  await controller.ready
})

afterEach(async () => {
  jest.restoreAllMocks()
  jest.useRealTimers()
  await fs.rm(directory, { recursive: true, force: true })
})

async function prepare() {
  return (await controller.prepare(request())).plan
}

async function run() {
  const plan = await prepare()
  const ack = controller.start(plan.planId)
  await controller.active.done
  return ack
}

test("refuses an unbounded cleanup record before writing a ledger", async () => {
  await expect(controller.output.write({ token: "a".repeat(64), parent: "x".repeat(8192) })).rejects.toMatchObject({ code: "OUTPUT_PATH" })
  await expect(fs.stat(controller.output.ledger)).rejects.toMatchObject({ code: "ENOENT" })
})

test.each(["close", "shutdown"])("%s holds the source until the export helper has actually closed", async (method) => {
  let reject, release
  const proc = {
    ended: false,
    result: new Promise((_resolve, r) => { reject = r }),
    closed: new Promise((r) => { release = r }),
    cancel: jest.fn(() => reject(new MediaError("EXPORT_CANCELLED")))
  }
  const service = new LocalMediaService({
    resolveProbe: options.resolveProbe,
    exportOptions: { ...options, runProcess: () => proc }
  })
  service.source = source
  const plan = (await service.exports.prepare(request())).plan
  service.exports.start(plan.planId)
  while (service.exports.job.state !== "running") await new Promise(setImmediate)
  let settled = false
  const closing = service[method]().then((value) => {
    settled = true
    return value
  })
  await new Promise(setImmediate)
  expect(proc.cancel).toHaveBeenCalledTimes(1)
  expect(settled).toBe(false)
  expect(service.source).toBe(source)
  await expect(service.open()).rejects.toMatchObject({ code: method === "shutdown" ? "CLOSED" : "EXPORT_BUSY" })
  proc.ended = true
  release()
  expect(await closing).toEqual({ closed: true })
  expect(service.source).toBeNull()
  expect(service.exports.job.state).toBe("cancelled")
  await expect(fs.stat(selected)).rejects.toMatchObject({ code: "ENOENT" })
  await expect(fs.stat(service.exports.output.ledger)).rejects.toMatchObject({ code: "ENOENT" })
})

test("maps actual non-contiguous stream ID, exposes no paths/argv in IPC summary, and records outputBytes + dragFile", async () => {
  const plan = await prepare()
  expect(plan).toMatchObject({ streamIndex: 7, codec: "pcm_s16le", extension: "wav", language: "rus", title: "Alternate", outputName: "audio.wav" })
  expect(JSON.stringify(plan)).not.toContain(directory)
  const ack = controller.start(plan.planId)
  expect(ack.job.state).toBe("reserved")
  expect(() => controller.start(plan.planId)).toThrow()
  await controller.active.done
  const snap = controller.snapshot()
  expect(snap.job).toMatchObject({ state: "completed", progress: 100, sourceBytes: 15, outputBytes: 11 })
  expect(await fs.readFile(selected, "utf8")).toBe("audio bytes")
  expect(await fs.readFile(source.selectedPath, "utf8")).toBe("original source")
  expect(controller.dragFile(ack.job.jobId)).toBe(await fs.realpath(selected))
  await controller.reveal(ack.job.jobId)
  expect(options.revealOutput).toHaveBeenCalledWith(await fs.realpath(selected))
})

test("1-click exportNow prepares and immediately executes in a single call", async () => {
  const { cancelled, snapshot } = await controller.exportNow(request())
  expect(cancelled).toBe(false)
  expect(snapshot.job.state).toBe("reserved")
  await controller.active.done
  expect(controller.job.state).toBe("completed")
  expect(await fs.readFile(selected, "utf8")).toBe("audio bytes")
})

test("automatic GPU-to-CPU fallback retries cleanly on software encoder when hardware pass fails", async () => {
  selected = path.join(directory, "converted.mp4")
  metadata = { streams: [{ index: 0, type: "video", codec: "h264", duration: 2 }, { index: 1, type: "audio", codec: "aac", duration: 2 }], formatNames: ["mov", "mp4"], duration: 2 }
  source.dto.streams[0].codec = "vp9"
  const calls = []
  controller.hardware = {
    detect: jest.fn(async () => ({
      videoEncoders: { h264: "h264_videotoolbox" },
      audioEncoders: { aac: "aac_at" }
    }))
  }
  controller.runProcess = jest.fn((_exe, args, { outputFd, outputPath, onProgress }) => {
    calls.push(args)
    expect(outputFd).toBe("ignore")
    expect(outputPath).toBeTruthy()
    expect(args.slice(-2)).toEqual(["-y", outputPath])
    if (args.includes("h264_videotoolbox")) {
      syncFs.writeFileSync(outputPath, "corrupt partial")
      return {
        result: Promise.reject(new MediaError("EXPORT_FAILED")),
        closed: Promise.resolve(),
        ended: true,
        cancel: jest.fn()
      }
    }
    expect(syncFs.statSync(outputPath).size).toBe(0)
    syncFs.writeFileSync(outputPath, "clean cpu mp4")
    onProgress(2)
    return finished()
  })

  await controller.exportNow({ sourceId: source.dto.sourceId, operation: "convert", preset: "mp4" })
  await controller.active.done
  expect(calls).toHaveLength(2)
  expect(calls[0]).toContain("h264_videotoolbox")
  expect(calls[1]).toContain("libx264")
  expect(controller.job).toMatchObject({ state: "completed", mode: "software" })
  expect(await fs.readFile(selected, "utf8")).toBe("clean cpu mp4")
})

test("2-pass target-size compression runs both passes with cumulative progress and cleans 2-pass log files", async () => {
  selected = path.join(directory, "discord-10mb.mp4")
  metadata = { streams: [{ index: 0, type: "video", codec: "h264", duration: 2 }, { index: 1, type: "audio", codec: "aac", duration: 2 }], formatNames: ["mov", "mp4"], duration: 2 }
  const seenPasses = []
  controller.runProcess = jest.fn((_exe, args, { outputFd, outputPath, cwd, onProgress }) => {
    const passIdx = args.indexOf("-pass")
    const passNum = args[passIdx + 1]
    const logPrefix = args[args.indexOf("-passlogfile") + 1]
    const resolvedPrefix = path.isAbsolute(logPrefix) ? logPrefix : path.join(cwd, logPrefix)
    seenPasses.push({ passNum, outputFd, outputPath, logPrefix, cwd })
    syncFs.writeFileSync(`${resolvedPrefix}-0.log`, "stats")
    syncFs.writeFileSync(`${resolvedPrefix}-0.log.mbtree`, "mbtree")
    if (passNum === "2" && outputPath) {
      syncFs.writeFileSync(outputPath, "two-pass-mp4-bytes")
    }
    onProgress(2)
    return finished()
  })

  await controller.exportNow({ sourceId: source.dto.sourceId, operation: "compress", targetMb: 10 })
  await controller.active.done
  expect(seenPasses.map((p) => p.passNum)).toEqual(["1", "2"])
  expect(seenPasses[0]).toMatchObject({ outputFd: "ignore", outputPath: null, logPrefix: "pass" })
  expect(seenPasses[0].cwd).toContain(".cliply-export-")
  expect(seenPasses[1].outputFd).toBe("ignore")
  expect(seenPasses[1].outputPath).toMatch(/output\.partial$/)
  expect(controller.job.state).toBe("completed")
  expect(controller.job.cleanupWarning).toBe(false)
  expect(await fs.readFile(selected, "utf8")).toBe("two-pass-mp4-bytes")
  expect((await fs.readdir(directory)).some((name) => name.startsWith(".cliply-export-"))).toBe(false)
})

test.each(["existing", "source", "symlink", "hardlink"])("never overwrites %s destination", async (kind) => {
  if (kind === "existing") await fs.writeFile(selected, "other")
  if (kind === "source") selected = source.selectedPath
  if (kind === "symlink") {
    try {
      await fs.symlink(source.selectedPath, selected)
    } catch (error) {
      if (process.platform === "win32" && error.code === "EPERM") return
      throw error
    }
  }
  if (kind === "hardlink") {
    await fs.link(source.selectedPath, selected)
    source.identity = await identify(source.selectedPath)
  }
  await expect(prepare()).rejects.toMatchObject({ code: "OUTPUT_EXISTS" })
  expect(await fs.readFile(source.selectedPath, "utf8")).toBe("original source")
})

test("exFAT/FAT32 volumes without hard-link support publish exclusively via O_EXCL copy without overwriting", async () => {
  jest.spyOn(fs, "link").mockRejectedValueOnce(Object.assign(new Error("exFAT no hardlinks"), { code: "ENOSYS" }))
  await run()
  expect(controller.job).toMatchObject({ state: "completed" })
  expect(await fs.readFile(selected, "utf8")).toBe("audio bytes")

  // Racing destination file during exFAT fallback still refuses to overwrite
  selected = path.join(directory, "race-exfat.wav")
  jest.spyOn(fs, "link").mockImplementationOnce(async (_from, to) => {
    await fs.writeFile(to, "protected existing file")
    throw Object.assign(new Error("exFAT no hardlinks"), { code: "ENOSYS" })
  })
  await run()
  expect(controller.job).toMatchObject({ state: "failed", error: "OUTPUT_EXISTS" })
  expect(await fs.readFile(selected, "utf8")).toBe("protected existing file")
})

test("destination race after validation preserves the third-party file", async () => {
  const link = fs.link.bind(fs)
  jest.spyOn(fs, "link").mockImplementationOnce(async (from, to) => {
    await fs.writeFile(to, "racing user file")
    return link(from, to)
  })
  await run()
  expect(controller.job).toMatchObject({ state: "failed", error: "OUTPUT_EXISTS" })
  expect(await fs.readFile(selected, "utf8")).toBe("racing user file")
})

test.each(["before", "during"])("changed source %s work cannot publish", async (when) => {
  const plan = await prepare()
  if (when === "before") await fs.appendFile(source.selectedPath, "changed")
  else {
    controller.runProbe = () => {
      syncFs.appendFileSync(source.selectedPath, "changed")
      return finished(metadata)
    }
  }
  controller.start(plan.planId)
  await controller.active.done
  expect(controller.job).toMatchObject({ state: "failed", error: "SOURCE_CHANGED" })
  await expect(fs.stat(selected)).rejects.toHaveProperty("code", "ENOENT")
})

test("cancel before spawn and duplicate cancel produce no output or helper", async () => {
  const plan = await prepare()
  const ack = controller.start(plan.planId)
  controller.cancel(ack.job.jobId)
  controller.cancel(ack.job.jobId)
  await controller.active.done
  expect(options.runProcess).not.toHaveBeenCalled()
  expect(controller.job.state).toBe("cancelled")
  await expect(fs.stat(selected)).rejects.toHaveProperty("code", "ENOENT")
})

test("failed output validation discards even an exit-zero output", async () => {
  metadata.streams.push({ index: 1, type: "video", codec: "h264" })
  await run()
  expect(controller.job).toMatchObject({ state: "failed", error: "OUTPUT_INVALID" })
  await expect(fs.stat(selected)).rejects.toHaveProperty("code", "ENOENT")
})

test.each([0, 0.1, 5, NaN])("invalid output duration %s is rejected", (duration) => {
  const plan = planExport(source.dto, request())
  expect(() => validateOutput(plan, { ...metadata, duration, streams: [{ ...metadata.streams[0], duration }] }, 100)).toThrow()
})

test("recovery cleans 2-pass log artifacts (including mid-pass-1 .mbtree.temp) and refuses unrelated files", async () => {
  const created = await controller.output.create(await destination(selected, "wav"))
  await created.handle.close()
  await fs.writeFile(path.join(created.record.directory, "pass-0.log.temp"), "stats-temp")
  await fs.writeFile(path.join(created.record.directory, "pass-0.log.mbtree.temp"), "mbtree-temp")
  await expect(new ExportOutput(options.storagePath).recover()).resolves.toBe(true)
  await expect(fs.stat(created.record.directory)).rejects.toMatchObject({ code: "ENOENT" })
})

test("missing FFmpeg fails in prepare before opening the destination dialog, and copy/2-pass skip GPU probing", async () => {
  controller.hardware = { detect: jest.fn(async () => ({ videoEncoders: {}, audioEncoders: {} })) }
  // Copy-mode wav extraction skips hardware.detect
  await prepare()
  expect(controller.hardware.detect).not.toHaveBeenCalled()

  // Missing FFmpeg rejects before selectDestination
  options.selectDestination.mockClear()
  controller.resolveFfmpeg = async () => path.join(directory, "missing-ffmpeg")
  await expect(prepare()).rejects.toMatchObject({ code: "FFMPEG_MISSING" })
  expect(options.selectDestination).not.toHaveBeenCalled()
})

test("isLocalAbsolutePath blocks Windows mixed-slash UNC, NT namespace, and drive-relative paths", () => {
  expect(isLocalAbsolutePath("C:\\Users\\me\\clip.mp4", "win32")).toBe(true)
  expect(isLocalAbsolutePath("\\\\?\\C:\\Users\\me\\clip.mp4", "win32")).toBe(true)
  for (const bad of [
    "\\\\host\\share\\clip.mp4",
    "//host/share/clip.mp4",
    "\\/host/share/clip.mp4",
    "/\\host\\share\\clip.mp4",
    "\\??\\UNC\\host\\share\\clip.mp4",
    "\\\\?\\UNC\\host\\share\\clip.mp4",
    "\\foo\\bar.mp4",
    "C:\\Users\\me\\clip.txt:hidden.mp4",
    "\\\\?\\C:\\Users\\me\\clip.txt:hidden.mp4"
  ]) {
    expect(isLocalAbsolutePath(bad, "win32")).toBe(false)
  }
  expect(isLocalAbsolutePath("/Users/me/clip.mp4", "darwin")).toBe(true)
  expect(isLocalAbsolutePath("//host/share/clip.mp4", "darwin")).toBe(false)
})
