const path = require("node:path")
const fs = require("node:fs")
const vm = require("node:vm")
const { pathToFileURL } = require("node:url")
const zlib = require("node:zlib")
const {
  registerLocalMedia,
  CHANNELS,
  DRAG_CHANNEL,
  FALLBACK_DRAG_ICON_DATA_URL,
  resolveDragIcon
} = require("../src/main/ipc/local-media")
const { MediaError } = require("../src/main/services/local-media/errors")

function setup() {
  const calls = new Map()
  const listeners = new Map()
  const ipcMain = {
    handle: (name, fn) => calls.set(name, fn),
    removeHandler: (name) => calls.delete(name),
    on: (name, fn) => listeners.set(name, fn),
    removeListener: (name) => listeners.delete(name)
  }
  const frame = { url: pathToFileURL(path.resolve(__dirname, "../src/main/renderer/dist/index.html")).href + "#/" }
  const startDrag = jest.fn()
  const window = { isDestroyed: () => false, webContents: { mainFrame: frame, startDrag } }
  const event = { sender: window.webContents, senderFrame: frame }
  const service = {
    exports: {
      prepare: jest.fn(async () => ({ cancelled: true, plan: null })),
      start: jest.fn(async () => ({ revision: 1, job: null })),
      exportNow: jest.fn(async () => ({ cancelled: false, snapshot: { revision: 1, job: null } })),
      cancel: jest.fn(async () => ({ revision: 2, job: null })),
      getState: jest.fn(async () => ({ revision: 0, job: null })),
      reveal: jest.fn(async () => ({ revealed: true })),
      dragFile: jest.fn(() => "/tmp/completed.mp4")
    },
    preview: {
      create: jest.fn(async () => ({ url: "opaque" })),
      revoke: jest.fn()
    },
    open: jest.fn(async () => ({ cancelled: true, source: null })),
    openDropped: jest.fn(async () => ({ cancelled: false, source: { sourceId: "s1" } })),
    openDownload: jest.fn(async () => ({ cancelled: false, source: { sourceId: "s2" } })),
    getState: jest.fn(async () => ({ source: null, busy: false })),
    close: jest.fn(async () => ({ closed: true }))
  }
  const fakeIcon = { isEmpty: () => false }
  const cleanup = registerLocalMedia({
    ipcMain,
    service,
    getWindow: () => window,
    getDragIcon: () => fakeIcon
  })
  return { calls, listeners, event, window, service, startDrag, fakeIcon, cleanup }
}

test("main-frame open, state and close expose only the narrow contract; cleanup removes handlers and drag listener", async () => {
  const { calls, listeners, event, cleanup } = setup()
  expect([...calls.keys()]).toEqual(CHANNELS)
  expect(listeners.has(DRAG_CHANNEL)).toBe(true)
  expect(await calls.get("media:open")(event)).toEqual({ success: true, data: { cancelled: true, source: null } })
  expect(await calls.get("media:get-state")(event)).toEqual({ success: true, data: { source: null, busy: false } })
  expect(await calls.get("media:close")(event)).toEqual({ success: true, data: { closed: true } })
  cleanup()
  expect(calls.size).toBe(0)
  expect(listeners.size).toBe(0)
})

test("export actions refuse foreign frames before calling the destination picker or writer", async () => {
  const { calls, event, service } = setup()
  const request = { sourceId: "11111111-1111-4111-8111-111111111111", operation: "convert", preset: "mp4" }
  expect((await calls.get("media:prepare-export")(event, request)).success).toBe(true)
  expect((await calls.get("media:export")(event, request)).success).toBe(true)
  expect(service.exports.prepare).toHaveBeenCalledWith(request)
  expect(service.exports.exportNow).toHaveBeenCalledWith(request)
  event.senderFrame = { url: event.senderFrame.url }
  for (const channel of [
    "media:prepare-export",
    "media:start-export",
    "media:export",
    "media:cancel-export",
    "media:export-state",
    "media:reveal-output"
  ]) {
    expect((await calls.get(channel)(event, request)).error.code).toBe("FORBIDDEN")
  }
})

test("preview bridge validates opaque IDs and owning sender; arbitrary paths never reach the service", async () => {
  const { calls, event, service } = setup()
  const id = "11111111-1111-4111-8111-111111111111"
  expect((await calls.get("media:preview")(event, id)).success).toBe(true)
  expect(service.preview.create).toHaveBeenCalledWith(id)
  expect((await calls.get("media:release-preview")(event, "a".repeat(64))).success).toBe(true)
  expect(service.preview.revoke).toHaveBeenCalledWith("a".repeat(64))
  for (const payload of ["/private/file", {}, null, "cliply-media://source/token", "../a", "a".repeat(9999)]) {
    for (const channel of ["media:preview", "media:release-preview"]) {
      expect((await calls.get(channel)(event, payload)).error.code).toBe("REQUEST_INVALID")
    }
  }
  expect((await calls.get("media:preview")(event, id, "extra")).error.code).toBe("REQUEST_INVALID")
  event.senderFrame = { url: event.senderFrame.url }
  expect((await calls.get("media:preview")(event, id)).error.code).toBe("FORBIDDEN")
  expect((await calls.get("media:release-preview")(event, "a".repeat(64))).error.code).toBe("FORBIDDEN")
})

test.each(["foreign window", "iframe", "missing frame", "foreign URL"])("rejects %s before opening a dialog", async (kind) => {
  const { calls, event, service } = setup()
  if (kind === "foreign window") event.sender = {}
  if (kind === "iframe") event.senderFrame = { url: event.senderFrame.url }
  if (kind === "missing frame") event.senderFrame = null
  if (kind === "foreign URL") event.senderFrame.url = "https://example.invalid/"
  expect(await calls.get("media:open")(event)).toMatchObject({ success: false, error: { code: "FORBIDDEN" } })
  expect(service.open).not.toHaveBeenCalled()
})

test.each(["/private/file.mp4", { path: "/private/file.mp4" }, { argv: ["-i", "https://example.invalid"] }, null])("rejects renderer arguments on media:open %p", async (payload) => {
  const { calls, event, service } = setup()
  expect(await calls.get("media:open")(event, payload)).toMatchObject({ success: false, error: { code: "REQUEST_INVALID" } })
  expect(service.open).not.toHaveBeenCalled()
})

test("navigation during a probe discards its reply and closes the registration", async () => {
  const { calls, event, service } = setup()
  service.open.mockImplementation(async () => {
    event.senderFrame.url = "https://example.invalid/"
    return { source: { filename: "private.mp4" } }
  })
  const reply = await calls.get("media:open")(event)
  expect(reply.error.code).toBe("FORBIDDEN")
  expect(service.close).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(reply)).not.toContain("private.mp4")
})

test("expected failures carry stable codes; unexpected errors cannot leak helper diagnostics/paths", async () => {
  const { calls, event, service } = setup()
  service.open.mockRejectedValueOnce(new MediaError("PROBE_MISSING")).mockRejectedValueOnce(new Error("/Users/private/cookies"))
  expect((await calls.get("media:open")(event)).error.code).toBe("PROBE_MISSING")
  expect(JSON.stringify(await calls.get("media:open")(event))).not.toContain("/Users/private")
})

test("native drag-out validates owning frame and job UUID before calling startDrag, and fallback PNG decodes cleanly", () => {
  const { listeners, event, service, startDrag, fakeIcon } = setup()
  const jobId = "11111111-1111-4111-8111-111111111111"
  listeners.get(DRAG_CHANNEL)(event, "/arbitrary/path")
  expect(startDrag).not.toHaveBeenCalled()
  listeners.get(DRAG_CHANNEL)(event, jobId)
  expect(service.exports.dragFile).toHaveBeenCalledWith(jobId)
  expect(startDrag).toHaveBeenCalledWith({ file: "/tmp/completed.mp4", icon: fakeIcon })

  // Verify FALLBACK_DRAG_ICON_DATA_URL contains a valid zlib-inflatable 16x16 RGBA PNG
  const png = Buffer.from(FALLBACK_DRAG_ICON_DATA_URL.replace(/^data:image\/png;base64,/, ""), "base64")
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
  let offset = 8
  const idat = []
  while (offset < png.length) {
    const length = png.readUInt32BE(offset)
    const type = png.subarray(offset + 4, offset + 8).toString("ascii")
    if (type === "IDAT") idat.push(png.subarray(offset + 8, offset + 8 + length))
    offset += 12 + length
  }
  expect(zlib.inflateSync(Buffer.concat(idat)).length).toBe(16 * (1 + 16 * 4))
  // Empty custom icon is rejected rather than passed to startDrag
  expect(resolveDragIcon(() => ({ isEmpty: () => true }))).toBeNull()
})

test("real preload forwards no raw string paths through open or forged openDroppedFile inputs", async () => {
  let api
  const invoke = jest.fn(async () => ({ success: true, data: {} }))
  const send = jest.fn()
  const realDroppedFile = { __genuineFile: true }
  const getPathForFile = jest.fn((f) => (f === realDroppedFile ? "/Users/me/clip.mp4" : ""))
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../src/preload/preload.js"), "utf8"), {
    require: () => ({
      contextBridge: { exposeInMainWorld: (name, value) => { if (name === "electronAPI") api = value } },
      ipcRenderer: { invoke, send, on: jest.fn(), removeListener: jest.fn() },
      webUtils: { getPathForFile }
    }),
    process: { platform: "darwin", versions: {} },
    console,
    window: { addEventListener: jest.fn() }
  })
  await api.media.open({ path: "/unapproved" })
  await api.media.openDroppedFile("/etc/passwd")
  await api.media.openDroppedFile({ path: "/etc/passwd" })
  await api.media.openDroppedFile(realDroppedFile)
  await api.media.openDownload("dl-123")
  expect(invoke.mock.calls).toEqual([
    ["media:open", undefined],
    ["media:open-dropped", null],
    ["media:open-dropped", null],
    ["media:open-dropped", "/Users/me/clip.mp4"],
    ["media:open-download", "dl-123"]
  ])
})
