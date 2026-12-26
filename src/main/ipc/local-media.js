const { trustedFrame } = require("../services/local-media/preview")
const { MediaError } = require("../services/local-media/errors")

const CHANNELS = [
  "media:open",
  "media:open-dropped",
  "media:open-download",
  "media:get-state",
  "media:close",
  "media:preview",
  "media:release-preview",
  "media:prepare-export",
  "media:start-export",
  "media:export",
  "media:cancel-export",
  "media:export-state",
  "media:reveal-output"
]

const DRAG_CHANNEL = "media:drag-output"

// 16x16 subtle file badge fallback so Electron startDrag never receives an empty icon.
const FALLBACK_DRAG_ICON_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAADklEQVR42mNk+M+AFzCOKhhVMPoAAI3CEBH3p8ePAAAAAElFTkSuQmCC"

function resolveDragIcon(getDragIcon) {
  try {
    const custom = getDragIcon?.()
    if (custom && !custom.isEmpty?.()) return custom
  } catch { /* fallback below */ }
  try {
    const { nativeImage } = require("electron")
    return nativeImage.createFromDataURL(FALLBACK_DRAG_ICON_DATA_URL)
  } catch {
    return null
  }
}

function registerLocalMedia({ ipcMain, service, getWindow, getDragIcon, isDevelopment = false }) {
  function authorized(event) {
    const window = getWindow()
    return Boolean(
      window &&
      event.sender === window.webContents &&
      trustedFrame(window, event.senderFrame, isDevelopment)
    )
  }

  const bindings = [
    ["media:open", "open"],
    ["media:open-dropped", "openDropped"],
    ["media:open-download", "openDownload"],
    ["media:get-state", "getState"],
    ["media:close", "close"],
    ["media:preview", "preview"],
    ["media:release-preview", "releasePreview"],
    ["media:prepare-export", "prepare"],
    ["media:start-export", "start"],
    ["media:export", "exportNow"],
    ["media:cancel-export", "cancel"],
    ["media:export-state", "exportState"],
    ["media:reveal-output", "reveal"]
  ]

  for (const [channel, method] of bindings) {
    ipcMain.handle(channel, async (event, ...args) => {
      try {
        if (!authorized(event)) throw new MediaError("FORBIDDEN")
        let data
        if (["prepare", "start", "exportNow", "cancel", "exportState", "reveal"].includes(method)) {
          if (method === "exportState") {
            if (args.some((arg) => arg !== undefined)) throw new MediaError("REQUEST_INVALID")
            data = await service.exports.getState()
          } else if (method === "prepare" || method === "exportNow") {
            if (args.length !== 1) throw new MediaError("REQUEST_INVALID")
            data = await service.exports[method](args[0])
          } else {
            if (args.length !== 1 || typeof args[0] !== "string" || !/^[a-f0-9-]{36}$/.test(args[0])) {
              throw new MediaError("REQUEST_INVALID")
            }
            data = await service.exports[method](args[0])
          }
        } else if (method === "preview" || method === "releasePreview") {
          if (
            args.length !== 1 ||
            typeof args[0] !== "string" ||
            !(method === "preview" ? /^[a-f0-9-]{36}$/ : /^[a-f0-9]{64}$/).test(args[0])
          ) {
            throw new MediaError("REQUEST_INVALID")
          }
          if (method === "preview") data = await service.preview.create(args[0])
          else {
            service.preview.revoke(args[0])
            data = { released: true }
          }
        } else if (method === "openDropped") {
          if (args.length !== 1 || typeof args[0] !== "string" || !args[0]) {
            throw new MediaError("SOURCE_INVALID")
          }
          data = await service.openDropped(args[0])
        } else if (method === "openDownload") {
          if (args.length !== 1 || typeof args[0] !== "string" || !args[0].trim() || args[0].length > 200) {
            throw new MediaError("REQUEST_INVALID")
          }
          data = await service.openDownload(args[0])
        } else {
          if (args.some((arg) => arg !== undefined)) throw new MediaError("REQUEST_INVALID")
          data = await service[method]()
        }
        if (!authorized(event)) {
          await service.close()
          throw new MediaError("FORBIDDEN")
        }
        return { success: true, data }
      } catch (error) {
        const isExport = CHANNELS.indexOf(channel) >= CHANNELS.indexOf("media:prepare-export")
        const safe = error instanceof MediaError ? error : new MediaError(isExport ? "EXPORT_FAILED" : "PROBE_FAILED")
        return { success: false, error: { code: safe.code, message: safe.message } }
      }
    })
  }

  const handleDrag = (event, jobId) => {
    try {
      if (!authorized(event)) return
      if (typeof jobId !== "string" || !/^[a-f0-9-]{36}$/.test(jobId)) return
      const file = service.exports?.dragFile?.(jobId)
      if (!file || typeof event.sender?.startDrag !== "function") return
      const icon = resolveDragIcon(getDragIcon)
      if (icon) event.sender.startDrag({ file, icon })
    } catch {
      /* ignore failed native drag gestures */
    }
  }
  ipcMain.on?.(DRAG_CHANNEL, handleDrag)

  return () => {
    CHANNELS.forEach((channel) => ipcMain.removeHandler(channel))
    if (typeof ipcMain.removeListener === "function") {
      ipcMain.removeListener(DRAG_CHANNEL, handleDrag)
    } else {
      ipcMain.removeAllListeners?.(DRAG_CHANNEL)
    }
  }
}

module.exports = { registerLocalMedia, CHANNELS, DRAG_CHANNEL }
