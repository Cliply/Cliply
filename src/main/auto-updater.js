// the app's own updates: electron-updater orchestration, platform delivery
// classification, direct asset links for non-self-updating installs, and
// silent-background vs explicit-manual UX separation.

const { app } = require("electron")
const { autoUpdater } = require("electron-updater")
const { APP_CONFIG } = require("./utils/constants")

const GITHUB_RELEASES_BASE = "https://github.com/Cliply/Cliply/releases"
const SAFE_VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/

function sanitizeVersion(version) {
  if (typeof version !== "string") return null
  const clean = version.trim().replace(/^v/i, "")
  return SAFE_VERSION_RE.test(clean) ? clean : null
}

/**
 * Decide whether the running build can swap itself in place or should offer a
 * 1-click direct package download.
 *
 * - Windows (NSIS): auto-downloads and installs in place.
 * - Linux AppImage (APPIMAGE set): auto-downloads and replaces in place.
 * - Linux .deb / system package (no APPIMAGE): owned by dpkg/root; offer .deb.
 * - macOS (unsigned Squirrel.Mac): ShipIt rejects unsigned swaps; offer .dmg.
 */
function resolveUpdateDelivery({
  platform = process.platform,
  env = process.env
} = {}) {
  if (platform === "darwin") {
    return {
      canAutoUpdate: false,
      delivery: "manual_mac",
      manualPlatform: "darwin"
    }
  }

  if (platform === "win32") {
    return {
      canAutoUpdate: true,
      delivery: "auto",
      manualPlatform: null
    }
  }

  if (platform === "linux") {
    const isAppImage = Boolean(
      env && typeof env.APPIMAGE === "string" && env.APPIMAGE.trim().length > 0
    )
    if (isAppImage) {
      return {
        canAutoUpdate: true,
        delivery: "auto",
        manualPlatform: null
      }
    }
    return {
      canAutoUpdate: false,
      delivery: "manual_deb",
      manualPlatform: "linux-deb"
    }
  }

  return {
    canAutoUpdate: false,
    delivery: "manual_deb",
    manualPlatform: platform
  }
}

/**
 * Build direct 1-click asset download and release-notes URLs matching
 * electron-builder's artifactName templates in package.json.
 */
function buildReleaseUrls(
  version,
  {
    platform = process.platform,
    arch = process.arch,
    delivery
  } = {}
) {
  const clean = sanitizeVersion(version)
  const latestUrl = `${GITHUB_RELEASES_BASE}/latest`
  if (!clean) {
    return {
      downloadUrl: latestUrl,
      releasePageUrl: latestUrl
    }
  }

  const releasePageUrl = `${GITHUB_RELEASES_BASE}/tag/v${clean}`
  const resolvedDelivery =
    delivery || resolveUpdateDelivery({ platform }).delivery

  if (resolvedDelivery === "manual_mac" || platform === "darwin") {
    return {
      downloadUrl: `${GITHUB_RELEASES_BASE}/download/v${clean}/Cliply-${clean}-arm64.dmg`,
      releasePageUrl
    }
  }

  if (resolvedDelivery === "manual_deb") {
    const debArch = arch === "arm64" ? "arm64" : "amd64"
    return {
      downloadUrl: `${GITHUB_RELEASES_BASE}/download/v${clean}/Cliply-${clean}-${debArch}.deb`,
      releasePageUrl
    }
  }

  return {
    downloadUrl: releasePageUrl,
    releasePageUrl
  }
}

/**
 * A tag pushed while CI is still uploading release assets (or a channel with no
 * published metadata yet) returns 404 on latest*.yml. Treat that as "no newer
 * release published yet" rather than surfacing our release pipeline to users.
 */
function isMissingReleaseFeedError(error) {
  const msg = String((error && error.message) || error || "").toLowerCase()
  if (!msg) return false
  if (msg.includes("no published versions")) return true
  if (
    (msg.includes("404") || msg.includes("cannot find")) &&
    (msg.includes("latest") ||
      msg.includes(".yml") ||
      msg.includes("channel") ||
      msg.includes("releases"))
  ) {
    return true
  }
  return false
}

function classifyAppUpdateError(error) {
  const msg = String((error && error.message) || error || "").toLowerCase()
  if (!msg) return "unknown"
  if (
    msg.includes("sha512") ||
    msg.includes("checksum") ||
    msg.includes("integrity") ||
    msg.includes("mismatch")
  ) {
    return "checksum"
  }
  if (
    msg.includes("signature") ||
    msg.includes("codesign") ||
    msg.includes("certificate")
  ) {
    return "signature"
  }
  if (
    msg.includes("eacces") ||
    msg.includes("eperm") ||
    msg.includes("permission") ||
    msg.includes("access is denied")
  ) {
    return "permission"
  }
  if (
    msg.includes("net::") ||
    msg.includes("enotfound") ||
    msg.includes("econn") ||
    msg.includes("etimedout") ||
    msg.includes("timeout") ||
    msg.includes("socket") ||
    msg.includes("network") ||
    msg.includes("offline") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504")
  ) {
    return "network"
  }
  return "unknown"
}

function userFacingUpdateError(error) {
  const kind = classifyAppUpdateError(error)
  if (kind === "network") {
    return "could not reach github releases. check your internet connection."
  }
  if (kind === "checksum") {
    return "downloaded update failed integrity verification. please try again."
  }
  if (kind === "permission") {
    return "permission denied while saving update."
  }
  if (kind === "signature") {
    return "update signature check failed. please download manually from github."
  }
  return "could not check for updates right now. please try again later."
}

// retry logic for update checks
async function checkForUpdatesWithRetry(
  maxRetries = APP_CONFIG.UPDATE_CONFIG.MAX_CHECK_RETRIES,
  updater = autoUpdater
) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await updater.checkForUpdates()
    } catch (error) {
      if (isMissingReleaseFeedError(error)) {
        throw error
      }
      console.error(`Update check attempt ${attempt} failed:`, error.message)

      if (attempt === maxRetries) {
        throw error
      }

      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000)
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}

// retry logic for update downloads
async function downloadUpdateWithRetry(
  maxRetries = APP_CONFIG.UPDATE_CONFIG.MAX_DOWNLOAD_RETRIES,
  updater = autoUpdater
) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await updater.downloadUpdate()
    } catch (error) {
      console.error(
        `Update download attempt ${attempt} failed:`,
        error.message
      )

      if (attempt === maxRetries) {
        throw error
      }

      const delay = 2000 * attempt
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}

function createAppUpdaterController(
  cliplyApp,
  {
    updater = autoUpdater,
    platform = process.platform,
    arch = process.arch,
    env = process.env,
    maxCheckRetries = APP_CONFIG.UPDATE_CONFIG.MAX_CHECK_RETRIES,
    maxDownloadRetries = APP_CONFIG.UPDATE_CONFIG.MAX_DOWNLOAD_RETRIES
  } = {}
) {
  const state = {
    activeTrigger: "startup",
    downloadTrigger: "startup",
    manualRequested: false,
    userVisibleDownload: false,
    inFlightCheck: null,
    inFlightDownload: null,
    reportedAvailableVersions: new Set()
  }

  const sendToRenderer = (channel, payload) => {
    const win = cliplyApp && cliplyApp.mainWindow
    if (win && !win.isDestroyed() && win.webContents) {
      if (payload === undefined) {
        win.webContents.send(channel)
      } else {
        win.webContents.send(channel, payload)
      }
    }
  }

  const captureAnalytics = (event, properties) => {
    const analytics =
      cliplyApp && cliplyApp.services && cliplyApp.services.analytics
    if (analytics && typeof analytics.capture === "function") {
      analytics.capture(event, properties)
    }
  }

  // Configure electron-updater without clobbering its checkForUpdatesAndNotify method
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = false
  updater.verifyUpdateCodeSignature = false

  updater.on("checking-for-update", () => {
    if (state.manualRequested) {
      sendToRenderer("update:checking")
    }
  })

  updater.on("update-available", (info = {}) => {
    const wasManual = state.manualRequested
    const trigger = state.activeTrigger
    state.manualRequested = false

    const { canAutoUpdate, delivery, manualPlatform } = resolveUpdateDelivery({
      platform,
      env
    })
    const { downloadUrl, releasePageUrl } = buildReleaseUrls(info.version, {
      platform,
      arch,
      delivery
    })
    const cleanVersion = sanitizeVersion(info.version)

    if (cleanVersion && !state.reportedAvailableVersions.has(cleanVersion)) {
      state.reportedAvailableVersions.add(cleanVersion)
      captureAnalytics("app_update_available", {
        to_version: cleanVersion,
        update_delivery: delivery,
        update_trigger: trigger
      })
    }

    if (!canAutoUpdate) {
      sendToRenderer("update:available", {
        version: info.version,
        releaseNotes: info.releaseNotes,
        releaseDate: info.releaseDate,
        requiresManualDownload: true,
        platform: manualPlatform,
        delivery,
        downloadUrl,
        releasePageUrl,
        manual: wasManual
      })
      return
    }

    state.downloadTrigger = trigger
    state.userVisibleDownload = wasManual

    sendToRenderer("update:available", {
      version: info.version,
      releaseNotes: info.releaseNotes,
      releaseDate: info.releaseDate,
      autoDownloading: true,
      delivery: "auto",
      downloadUrl,
      releasePageUrl,
      manual: wasManual
    })

    void controller.download({ manual: wasManual }).catch(() => {
      // handled inside controller.download()
    })
  })

  updater.on("update-not-available", () => {
    if (state.manualRequested) {
      state.manualRequested = false
      sendToRenderer("update:not-available")
    }
  })

  updater.on("download-progress", (progress = {}) => {
    sendToRenderer("update:download-progress", {
      percent: Math.round(progress.percent || 0),
      bytesPerSecond: progress.bytesPerSecond,
      total: progress.total,
      transferred: progress.transferred
    })
  })

  updater.on("update-downloaded", (info = {}) => {
    updater.autoInstallOnAppQuit = true
    state.userVisibleDownload = false

    const { releasePageUrl } = buildReleaseUrls(info.version, {
      platform,
      arch,
      delivery: "auto"
    })
    const cleanVersion = sanitizeVersion(info.version)
    if (cleanVersion) {
      captureAnalytics("app_update_downloaded", {
        to_version: cleanVersion,
        update_trigger: state.downloadTrigger || state.activeTrigger
      })
    }

    sendToRenderer("update:downloaded", {
      version: info.version,
      autoInstallOnQuit: true,
      delivery: "auto",
      releasePageUrl
    })
  })

  // Note: electron-updater emits "error" before rejecting checkForUpdates() /
  // downloadUpdate(). Swallowing transient retry errors here and reporting once
  // after check() / download() settles avoids duplicate toasts & analytics.
  updater.on("error", (error) => {
    console.warn(
      "Auto-updater event warning:",
      (error && error.message) || error
    )
  })

  const controller = {
    state,

    async check({ manual = false, trigger } = {}) {
      const resolvedTrigger = manual ? "manual" : trigger || "startup"

      if (state.inFlightCheck) {
        if (manual && !state.manualRequested) {
          state.manualRequested = true
          state.activeTrigger = "manual"
          sendToRenderer("update:checking")
        }
        return state.inFlightCheck
      }

      state.activeTrigger = resolvedTrigger
      state.manualRequested = Boolean(manual)

      const run = (async () => {
        try {
          await checkForUpdatesWithRetry(
            manual ? 1 : maxCheckRetries,
            updater
          )
        } catch (error) {
          const wasManual = state.manualRequested
          state.manualRequested = false

          if (isMissingReleaseFeedError(error)) {
            if (wasManual) {
              sendToRenderer("update:not-available")
            }
            return
          }

          captureAnalytics("app_update_failed", {
            update_stage: "check",
            update_trigger: state.activeTrigger,
            app_update_error: classifyAppUpdateError(error)
          })

          if (wasManual) {
            sendToRenderer("update:error", {
              message: userFacingUpdateError(error)
            })
          }
        } finally {
          state.inFlightCheck = null
        }
      })()

      state.inFlightCheck = run
      return run
    },

    async download({ manual = false } = {}) {
      if (manual) {
        state.userVisibleDownload = true
      }
      if (state.inFlightDownload) {
        return state.inFlightDownload
      }

      const run = (async () => {
        try {
          await downloadUpdateWithRetry(maxDownloadRetries, updater)
        } catch (error) {
          const shouldNotify = state.userVisibleDownload
          state.userVisibleDownload = false

          captureAnalytics("app_update_failed", {
            update_stage: "download",
            update_trigger: state.downloadTrigger || state.activeTrigger,
            app_update_error: classifyAppUpdateError(error)
          })

          if (shouldNotify) {
            sendToRenderer("update:error", {
              message: userFacingUpdateError(error)
            })
          }
          throw error
        } finally {
          state.inFlightDownload = null
        }
      })()

      state.inFlightDownload = run
      return run
    }
  }

  return controller
}

// setup auto-updater
function setupAutoUpdater(cliplyApp, options = {}) {
  try {
    if (!cliplyApp || cliplyApp._autoUpdaterInitialized) {
      return cliplyApp && cliplyApp.updaterController
    }
    cliplyApp._autoUpdaterInitialized = true

    const controller = createAppUpdaterController(cliplyApp, options)
    cliplyApp.updaterController = controller
    if (cliplyApp.ipcHandlers) {
      cliplyApp.ipcHandlers.updaterController = controller
    }

    const isDev = process.env.NODE_ENV === "development"

    app.whenReady().then(() => {
      if (cliplyApp.isQuitting || cliplyApp.hasShutDown) return

      // Check on every production launch after a short settle delay (silent in background)
      cliplyApp.startupUpdateTimer = setTimeout(() => {
        cliplyApp.startupUpdateTimer = null
        if (!cliplyApp.isQuitting && !isDev) {
          controller.check({ manual: false, trigger: "startup" }).catch((error) => {
            console.error("Startup update check failed:", error)
          })
        }
      }, 3000)
      if (typeof cliplyApp.startupUpdateTimer.unref === "function") {
        cliplyApp.startupUpdateTimer.unref()
      }

      cliplyApp.setupPeriodicUpdateChecks()
    })

    return controller
  } catch (error) {
    console.error("Auto-updater setup failed:", error)
    return null
  }
}

// setup periodic update checks
function setupPeriodicUpdateChecks(cliplyApp) {
  const isDev = process.env.NODE_ENV === "development"
  const checkInterval = APP_CONFIG.UPDATE_CONFIG.PERIODIC_CHECK_INTERVAL

  if (cliplyApp.periodicUpdateTimer) {
    clearInterval(cliplyApp.periodicUpdateTimer)
  }

  // unref'd like every other timer here: a 12-hour interval is the longest
  // lived handle in the process, and an armed one is on its own enough to
  // hold the event loop open long after there is anything left to do
  cliplyApp.periodicUpdateTimer = setInterval(() => {
    if (!cliplyApp.isQuitting && !isDev) {
      const runCheck = cliplyApp.updaterController
        ? cliplyApp.updaterController.check({
            manual: false,
            trigger: "periodic"
          })
        : cliplyApp.checkForUpdatesWithRetry()
      Promise.resolve(runCheck).catch((error) => {
        console.error("Periodic update check failed:", error)
      })
    }
  }, checkInterval)

  if (typeof cliplyApp.periodicUpdateTimer.unref === "function") {
    cliplyApp.periodicUpdateTimer.unref()
  }
}

module.exports = {
  setupAutoUpdater,
  createAppUpdaterController,
  checkForUpdatesWithRetry,
  downloadUpdateWithRetry,
  setupPeriodicUpdateChecks,
  resolveUpdateDelivery,
  buildReleaseUrls,
  isMissingReleaseFeedError,
  classifyAppUpdateError
}
