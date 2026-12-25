// Exercises the real Electron startup/window/preload/IPC boundary without
// download services, telemetry, external requests or existing user data.
// Build the renderer first, then: npm run smoke:electron
const fs = require("fs")
const os = require("os")
const path = require("path")
const assert = require("assert/strict")

if (!process.versions.electron) {
  const { spawnSync } = require("child_process")
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "cliply-runtime-"))
  const env = { ...process.env, NODE_ENV: "production" }
  delete env.ELECTRON_RUN_AS_NODE
  let result
  try {
    const args = [__filename, userData]
    // Source-tree Electron has no installed AppArmor profile on CI. Packaged
    // Linux checks exercise the real launchers without this test-only flag.
    if (process.platform === "linux" && process.env.CLIPLY_SMOKE_NO_SANDBOX === "1") args.push("--no-sandbox")
    result = spawnSync(require("electron"), args, {
      env, stdio: "inherit", timeout: 60000
    })
  } finally {
    fs.rmSync(userData, { recursive: true, force: true })
  }
  if (result.error) console.error(result.error.message)
  process.exit(result.status ?? 1)
} else {
  const { app, ipcMain, dialog, session } = require("electron")
  const userData = process.env.CLIPLY_SMOKE_USER_DATA || process.argv[2]
  const appRoot = process.env.CLIPLY_SMOKE_APP_ROOT === "bundled"
    ? path.join(process.resourcesPath, "cliply-under-test.asar")
    : path.resolve(__dirname, "..")
  app.setPath("userData", userData)
  app.setPath("sessionData", userData)
  const watchdog = setTimeout(() => {
    console.error("Electron smoke timed out")
    app.exit(1)
  }, 45000)

  const fail = (error) => {
    console.error(error)
    clearTimeout(watchdog)
    app.exit(1)
  }
  process.on("uncaughtException", fail)
  process.on("unhandledRejection", fail)
  // Startup failures should fail CI, rather than leave a modal dialog waiting.
  dialog.showErrorBox = (title, message) => { throw new Error(title + ": " + message) }

  app.whenReady().then(async () => {
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*"] },
      (_details, callback) => callback({ cancel: true })
    )
    const CliplyApp = require(path.join(appRoot, "src/main/index"))
    if (process.platform === "linux" && process.env.CLIPLY_SMOKE_APP_ROOT === "bundled") {
      const bundledRequire = require("node:module").createRequire(path.join(appRoot, "package.json"))
      const updater = bundledRequire("electron-updater").autoUpdater
      const marker = path.join(process.resourcesPath, "package-type")
      const packageType = fs.existsSync(marker) ? fs.readFileSync(marker, "utf8").trim() : null
      const expected = process.env.APPIMAGE ? "AppImageUpdater" : "DebUpdater"
      assert.equal(updater.constructor.name, expected, "updater matches the installed package format")
      assert.equal(packageType, process.env.APPIMAGE ? null : "deb")
      console.log("packaged Linux updater selected:", expected)
    }
    const cliplyApp = new CliplyApp()
    cliplyApp.initializeServices = async () => {
      ipcMain.handle("settings:get-download-count", () => ({ success: true, data: { count: 123 } }))
      ipcMain.handle("settings:get-download-path", () => ({
        success: true, data: { path: userData, exists: true, writable: true }
      }))
      ipcMain.handle("download:get-list", () => ({
        success: true, data: { seq: 1, rows: [], lifetimeCompleted: 123 }
      }))
      ipcMain.handle("cookies:status", () => ({ success: true, data: { signed_in: false } }))
      ipcMain.handle("window:is-fullscreen", () => ({
        success: true,
        data: { isFullscreen: Boolean(cliplyApp.mainWindow?.isFullScreen?.()) }
      }))
      ipcMain.handle("video:get-info", (_event, request) => {
        assert.equal(request.platform, "instagram")
        assert.equal(request.url, "https://www.instagram.com/reel/Example123/")
        return { success: true, data: { title: "Instagram smoke", duration: 0, duration_string: "00:00", thumbnail: null, uploader: "Example" } }
      })
      ipcMain.handle("video:download-combined", (_event, request) => {
        assert.equal(request.platform, "instagram")
        assert.equal(request.download_id, "instagram_smoke")
        return { success: true, data: { download_id: request.download_id, status: "started", type: "combined" } }
      })
    }
    cliplyApp.createMenu = () => {}
    cliplyApp.reportLaunch = () => {}
    cliplyApp.setupAutoUpdater = () => {}
    const createWindow = cliplyApp.createWindow.bind(cliplyApp)
    const loaded = new Promise((resolve, reject) => {
      cliplyApp.createWindow = () => {
        createWindow()
        const window = cliplyApp.mainWindow
        window.show = () => {}
        window.webContents.once("did-finish-load", resolve)
        window.webContents.once("preload-error", (_event, _preload, error) => reject(error))
        window.webContents.once("render-process-gone", (_event, details) => reject(new Error(details.reason)))
      }
    })
    await cliplyApp.initialize()
    await loaded
    const state = await cliplyApp.mainWindow.webContents.executeJavaScript(
      `(async () => {
        const response = await window.electronAPI.settings.getDownloadCount()
        const fullscreen = await window.electronAPI.window.isFullscreen()
        const instagram = await window.electronAPI.instagram.getInfo("https://www.instagram.com/reel/Example123/")
        const download = await window.electronAPI.instagram.download({
          url: "https://www.instagram.com/reel/Example123/",
          download_id: "instagram_smoke", platform: "youtube"
        })
        const titlebar = document.querySelector("[data-window-titlebar]")
        const titlebarStyle = titlebar ? window.getComputedStyle(titlebar) : null
        return {
          count: response.data.count,
          isFullscreen: fullscreen.data.isFullscreen,
          titlebarHeight: titlebar ? Math.round(titlebar.getBoundingClientRect().height) : 0,
          titlebarDragRegion: titlebarStyle ? titlebarStyle.getPropertyValue("-webkit-app-region").trim() : null,
          instagramTitle: instagram.data.title,
          instagramDownloadStatus: download.data.status,
          platform: window.electronAPI.platform.platform,
          electron: window.electronAPI.platform.versions.electron,
          rendered: document.getElementById("root")?.childElementCount > 0,
          nodeIsolated: typeof require === "undefined"
        }
      })()`
    )
    assert.equal(state.count, 123, "preload IPC round trip")
    assert.equal(state.isFullscreen, false, "window fullscreen IPC round trip")
    if (process.platform === "darwin") {
      assert.equal(state.titlebarHeight, 38, "macOS titlebar drag strip is 38px tall")
      assert.equal(state.titlebarDragRegion, "drag", "macOS titlebar strip is draggable")
    } else {
      assert.equal(state.titlebarHeight, 0, "non-macOS does not render custom titlebar strip")
    }
    assert.equal(state.instagramTitle, "Instagram smoke", "Instagram metadata bridge")
    assert.equal(state.instagramDownloadStatus, "started", "Instagram download bridge fixes the platform")
    assert.equal(state.rendered, true, "React mounted from the built file")
    assert.equal(state.nodeIsolated, true, "renderer has no Node require")
    assert.equal(state.electron, process.versions.electron)
    console.log("Electron runtime smoke passed:", JSON.stringify(state))
    clearTimeout(watchdog)
    cliplyApp.mainWindow.destroy()
    app.exit(0)
  }).catch(fail)
}
