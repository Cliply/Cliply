// the app's own updates: electron-updater orchestration, runtime Developer ID
// code-signature detection, zero-rate-limit GitHub release checks for builds
// electron-updater cannot update in place (.deb and unsigned macOS), and
// authoritative state snapshots for the renderer.

const { execFile } = require("child_process")
const electron = require("electron")
const { app } = electron
const { autoUpdater } = require("electron-updater")
const { createHttpClient } = require("./services/ytdlp/http")
const { APP_CONFIG } = require("./utils/constants")

const GITHUB_RELEASES_BASE = "https://github.com/Cliply/Cliply/releases"
const GITHUB_RELEASES_LATEST_URL = `${GITHUB_RELEASES_BASE}/latest`
const SAFE_VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/
const RESUME_CHECK_COOLDOWN_MS = 4 * 60 * 60 * 1000

function sanitizeVersion(version) {
  if (typeof version !== "string") return null
  const clean = version.trim().replace(/^v/i, "")
  return SAFE_VERSION_RE.test(clean) ? clean : null
}

function parseSemver(version) {
  const clean = sanitizeVersion(version)
  if (!clean) return null
  const [core, prerelease = ""] = clean.split("-", 2)
  const parts = core.split(".").map((n) => Number(n))
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    return null
  }
  return {
    major: parts[0],
    minor: parts[1],
    patch: parts[2],
    prerelease: prerelease ? prerelease.split(".") : []
  }
}

/**
 * Strict semver comparison (>0 when a > b, <0 when a < b, 0 when equal).
 * Stable releases rank higher than prereleases of the same major.minor.patch.
 */
function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0

  if (pa.major !== pb.major) return pa.major - pb.major
  if (pa.minor !== pb.minor) return pa.minor - pb.minor
  if (pa.patch !== pb.patch) return pa.patch - pb.patch

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0
  if (pa.prerelease.length === 0) return 1
  if (pb.prerelease.length === 0) return -1

  const len = Math.max(pa.prerelease.length, pb.prerelease.length)
  for (let i = 0; i < len; i++) {
    const sa = pa.prerelease[i]
    const sb = pb.prerelease[i]
    if (sa === undefined) return -1
    if (sb === undefined) return 1
    if (sa === sb) continue
    const na = /^\d+$/.test(sa) ? Number(sa) : null
    const nb = /^\d+$/.test(sb) ? Number(sb) : null
    if (na !== null && nb !== null) return na - nb
    if (na !== null) return -1
    if (nb !== null) return 1
    return sa < sb ? -1 : 1
  }
  return 0
}

/**
 * Detect whether a packaged macOS build carries a genuine Apple Developer ID
 * signature (as opposed to ad-hoc `-`). Cached per process; injectable for tests.
 *
 * Once signed & notarized with an Apple Developer certificate, Squirrel.Mac can
 * perform full silent background updates via Cliply-X.Y.Z-arm64-mac.zip with no
 * manual DMG step required.
 */
let cachedMacCodeSigned = null

async function detectMacCodeSigned({
  platform = process.platform,
  execPath = process.execPath,
  isPackaged = Boolean(app && app.isPackaged),
  execFileFn = execFile,
  useCache = true
} = {}) {
  if (platform !== "darwin" || !isPackaged || !execPath) {
    return false
  }
  if (useCache && cachedMacCodeSigned !== null) {
    return cachedMacCodeSigned
  }

  const signed = await new Promise((resolve) => {
    try {
      execFileFn(
        "/usr/bin/codesign",
        ["-dv", "--verbose=2", execPath],
        { timeout: 4000 },
        (error, stdout = "", stderr = "") => {
          if (error) {
            resolve(false)
            return
          }
          const output = `${stdout}\n${stderr}`
          const isDeveloperId =
            output.includes("Authority=Developer ID Application:") &&
            !output.includes("Signature=adhoc")
          resolve(isDeveloperId)
        }
      )
    } catch {
      resolve(false)
    }
  })

  if (useCache) {
    cachedMacCodeSigned = signed
  }
  return signed
}

/**
 * Decide whether the running build can swap itself in place or should offer a
 * 1-click direct package download.
 *
 * - Windows (NSIS): auto-downloads and silently installs in place (/S --force-run).
 * - macOS (Developer ID signed): Squirrel.Mac auto-downloads and swaps in place.
 * - macOS (unsigned / ad-hoc): ShipIt rejects unsigned swaps; offer direct .dmg.
 * - Linux AppImage (APPIMAGE set): auto-downloads and replaces in place.
 * - Linux .deb / system package (no APPIMAGE): owned by dpkg/root; offer direct .deb.
 */
function resolveUpdateDelivery({
  platform = process.platform,
  env = process.env,
  macCodeSigned = false
} = {}) {
  if (platform === "darwin") {
    if (macCodeSigned) {
      return {
        canAutoUpdate: true,
        delivery: "auto",
        manualPlatform: null
      }
    }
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

  if (resolvedDelivery === "manual_mac") {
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
 * Parse a version string from GitHub's `/releases/latest` redirect Location
 * (e.g. `https://github.com/Cliply/Cliply/releases/tag/v0.5.0` -> `"0.5.0"`).
 */
function parseVersionFromRedirectLocation(location) {
  if (typeof location !== "string" || !location) return null
  const match = location.match(/\/releases\/tag\/v?([^/?#]+)$/i)
  if (!match) return null
  return sanitizeVersion(decodeURIComponent(match[1]))
}

/**
 * Lightweight zero-rate-limit check against GitHub's `/releases/latest` 302
 * redirect. Used for Linux `.deb` installs (where electron-updater's
 * AppImageUpdater refuses to run at all) and unsigned macOS installs.
 */
async function fetchLatestGithubReleaseVersion(httpClient) {
  const client = httpClient || createHttpClient()
  const location = await client.getRedirectLocation(GITHUB_RELEASES_LATEST_URL, {
    timeoutMs: 15000,
    connectTimeoutMs: 8000
  })
  return parseVersionFromRedirectLocation(location)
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
    msg.includes("could not resolve") ||
    msg.includes("could not connect") ||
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
  return runWithRetry(maxRetries, () => updater.checkForUpdates(), {
    baseDelayMs: 1000,
    exponential: true,
    label: "Update check"
  })
}

// retry logic for update downloads
async function downloadUpdateWithRetry(
  maxRetries = APP_CONFIG.UPDATE_CONFIG.MAX_DOWNLOAD_RETRIES,
  updater = autoUpdater
) {
  return runWithRetry(maxRetries, () => updater.downloadUpdate(), {
    baseDelayMs: 2000,
    exponential: false,
    label: "Update download"
  })
}

async function runWithRetry(
  maxRetries,
  operation,
  { baseDelayMs, exponential, label }
) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation()
    } catch (error) {
      if (isMissingReleaseFeedError(error)) {
        throw error
      }
      console.error(`${label} attempt ${attempt} failed:`, error.message)

      if (attempt === maxRetries) {
        throw error
      }

      const delay = exponential
        ? Math.min(baseDelayMs * Math.pow(2, attempt - 1), 10000)
        : baseDelayMs * attempt
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}

function readCurrentAppVersion(cliplyApp) {
  if (cliplyApp && typeof cliplyApp.version === "string") {
    return cliplyApp.version
  }
  if (app && typeof app.getVersion === "function") {
    try {
      return app.getVersion()
    } catch {
      // fall through
    }
  }
  try {
    return require("../../package.json").version
  } catch {
    return "0.0.0"
  }
}

function createAppUpdaterController(
  cliplyApp,
  {
    updater = autoUpdater,
    platform = process.platform,
    arch = process.arch,
    env = process.env,
    currentVersion,
    macCodeSigned,
    detectMacSignedFn = detectMacCodeSigned,
    httpClient = null,
    useDirectGithubCheckForManual = Boolean(httpClient),
    maxCheckRetries = APP_CONFIG.UPDATE_CONFIG.MAX_CHECK_RETRIES,
    maxDownloadRetries = APP_CONFIG.UPDATE_CONFIG.MAX_DOWNLOAD_RETRIES,
    nowFn = () => Date.now(),
    resumeCooldownMs = RESUME_CHECK_COOLDOWN_MS
  } = {}
) {
  const state = {
    activeTrigger: "startup",
    downloadTrigger: "startup",
    manualRequested: false,
    userVisibleDownload: false,
    lastCheckAt: 0,
    inFlightCheck: null,
    inFlightDownload: null,
    macCodeSigned: typeof macCodeSigned === "boolean" ? macCodeSigned : null,
    reportedAvailableVersions: new Set(),
    snapshot: {
      phase: "idle",
      info: null,
      progress: null,
      error: null,
      manual: false
    }
  }

  const resolveMacSigned = async () => {
    if (platform !== "darwin") return false
    if (typeof state.macCodeSigned === "boolean") return state.macCodeSigned
    state.macCodeSigned = Boolean(await detectMacSignedFn({ platform }))
    return state.macCodeSigned
  }

  const getDeliverySync = () =>
    resolveUpdateDelivery({
      platform,
      env,
      macCodeSigned: Boolean(state.macCodeSigned)
    })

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

  const handleAvailableRelease = (info = {}) => {
    const wasManual = state.manualRequested
    const trigger = state.activeTrigger
    state.manualRequested = false

    const { canAutoUpdate, delivery, manualPlatform } = getDeliverySync()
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
      const payload = {
        version: info.version,
        releaseNotes: info.releaseNotes,
        releaseDate: info.releaseDate,
        requiresManualDownload: true,
        platform: manualPlatform,
        delivery,
        downloadUrl,
        releasePageUrl,
        manual: wasManual
      }
      state.snapshot = {
        phase: "manual_available",
        info: payload,
        progress: null,
        error: null,
        manual: wasManual
      }
      sendToRenderer("update:available", payload)
      return
    }

    state.downloadTrigger = trigger
    state.userVisibleDownload = wasManual

    const payload = {
      version: info.version,
      releaseNotes: info.releaseNotes,
      releaseDate: info.releaseDate,
      autoDownloading: true,
      delivery: "auto",
      downloadUrl,
      releasePageUrl,
      manual: wasManual
    }

    // Do not downgrade an already-downloaded update back to downloading
    if (
      state.snapshot.phase === "ready_to_install" &&
      state.snapshot.info &&
      sanitizeVersion(state.snapshot.info.version) === cleanVersion
    ) {
      sendToRenderer("update:downloaded", {
        ...state.snapshot.info,
        manual: wasManual
      })
      return
    }

    state.snapshot = {
      phase: "downloading",
      info: payload,
      progress: state.snapshot.progress,
      error: null,
      manual: wasManual
    }

    sendToRenderer("update:available", payload)

    void controller.download({ manual: wasManual }).catch(() => {
      // handled inside controller.download()
    })
  }

  const handleNotAvailable = () => {
    if (
      state.snapshot.phase !== "ready_to_install" &&
      state.snapshot.phase !== "manual_available"
    ) {
      state.snapshot = {
        phase: "idle",
        info: null,
        progress: null,
        error: null,
        manual: false
      }
    }
    if (state.manualRequested) {
      state.manualRequested = false
      sendToRenderer("update:not-available")
    }
  }

  // Configure electron-updater without clobbering checkForUpdatesAndNotify.
  // Keep autoInstallOnAppQuit armed from the start (safe while autoDownload is
  // false) so both NsisUpdater/AppImageUpdater and Squirrel.Mac arm quit hooks.
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = true
  updater.verifyUpdateCodeSignature = false

  updater.on("checking-for-update", () => {
    if (state.manualRequested) {
      sendToRenderer("update:checking")
    }
  })

  updater.on("update-available", (info = {}) => {
    handleAvailableRelease(info)
  })

  updater.on("update-not-available", () => {
    handleNotAvailable()
  })

  updater.on("download-progress", (progress = {}) => {
    const formatted = {
      percent: Math.round(progress.percent || 0),
      bytesPerSecond: progress.bytesPerSecond,
      total: progress.total,
      transferred: progress.transferred
    }
    if (state.snapshot.phase !== "ready_to_install") {
      state.snapshot = {
        ...state.snapshot,
        phase: "downloading",
        progress: formatted
      }
    }
    sendToRenderer("update:download-progress", formatted)
  })

  updater.on("update-downloaded", async (info = {}) => {
    updater.autoInstallOnAppQuit = true
    const wasManual = Boolean(state.userVisibleDownload)
    state.userVisibleDownload = false

    // On signed macOS, electron-updater's MacUpdater emits "update-downloaded"
    // right before native Squirrel.Mac streams and unzips the archive from its
    // localhost proxy. Wait until nativeUpdater finishes staging ShipIt so an
    // immediate close or restart never kills the proxy mid-unzip.
    if (
      platform === "darwin" &&
      updater.nativeUpdater &&
      typeof updater.nativeUpdater.once === "function" &&
      updater.squirrelDownloadedUpdate === false
    ) {
      const staged = await new Promise((resolve) => {
        const cleanup = () => {
          if (typeof updater.nativeUpdater.removeListener === "function") {
            updater.nativeUpdater.removeListener("update-downloaded", onReady)
            updater.nativeUpdater.removeListener("error", onError)
          }
        }
        const onReady = () => {
          cleanup()
          resolve(true)
        }
        const onError = () => {
          cleanup()
          resolve(false)
        }
        updater.nativeUpdater.once("update-downloaded", onReady)
        updater.nativeUpdater.once("error", onError)
      })
      if (!staged) {
        return
      }
    }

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

    const payload = {
      version: info.version,
      autoInstallOnQuit: true,
      delivery: "auto",
      releasePageUrl,
      manual: wasManual
    }
    state.snapshot = {
      phase: "ready_to_install",
      info: payload,
      progress: null,
      error: null,
      manual: wasManual
    }
    sendToRenderer("update:downloaded", payload)
  })

  // electron-updater emits "error" before rejecting checkForUpdates() /
  // downloadUpdate(). Reporting once when check() / download() settles avoids
  // duplicate toasts & duplicate analytics during retry backoff.
  updater.on("error", (error) => {
    console.warn(
      "Auto-updater event warning:",
      (error && error.message) || error
    )
  })

  const checkViaGithubRedirect = async () => {
    if (state.manualRequested) {
      sendToRenderer("update:checking")
    }
    const latestVersion = await fetchLatestGithubReleaseVersion(httpClient)
    const installedVersion = currentVersion || readCurrentAppVersion(cliplyApp)
    if (latestVersion && compareSemver(latestVersion, installedVersion) > 0) {
      handleAvailableRelease({ version: latestVersion })
    } else {
      handleNotAvailable()
    }
  }

  const controller = {
    state,

    getState() {
      return {
        phase: state.snapshot.phase,
        info: state.snapshot.info ? { ...state.snapshot.info } : null,
        progress: state.snapshot.progress
          ? { ...state.snapshot.progress }
          : null,
        error: state.snapshot.error,
        manual: state.snapshot.manual
      }
    },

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
      state.lastCheckAt = nowFn()

      const run = (async () => {
        try {
          const isMacSigned = await resolveMacSigned()
          const { delivery } = resolveUpdateDelivery({
            platform,
            env,
            macCodeSigned: isMacSigned
          })

          // On Linux .deb, electron-updater's AppImageUpdater.isUpdaterActive()
          // returns false and skips checking altogether. Use our lightweight
          // zero-rate-limit GitHub redirect check for .deb (and for manual_mac
          // whenever a direct httpClient is configured).
          const shouldCheckViaGithub =
            delivery === "manual_deb" ||
            (delivery === "manual_mac" && useDirectGithubCheckForManual)

          if (shouldCheckViaGithub) {
            await runWithRetry(
              manual ? 1 : maxCheckRetries,
              checkViaGithubRedirect,
              {
                baseDelayMs: 1000,
                exponential: true,
                label: "GitHub release check"
              }
            )
          } else {
            await checkForUpdatesWithRetry(
              manual ? 1 : maxCheckRetries,
              updater
            )
          }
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
            const message = userFacingUpdateError(error)
            if (
              state.snapshot.phase !== "ready_to_install" &&
              state.snapshot.phase !== "manual_available"
            ) {
              state.snapshot = {
                ...state.snapshot,
                phase: "error",
                error: message
              }
            }
            sendToRenderer("update:error", { message })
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

          const message = userFacingUpdateError(error)
          if (state.snapshot.phase === "downloading") {
            state.snapshot = {
              ...state.snapshot,
              phase: "idle",
              progress: null,
              error: shouldNotify ? message : null
            }
          }

          if (shouldNotify) {
            sendToRenderer("update:error", { message })
          }
          throw error
        } finally {
          state.inFlightDownload = null
        }
      })()

      state.inFlightDownload = run
      return run
    },

    handleSystemResume() {
      if (cliplyApp && (cliplyApp.isQuitting || cliplyApp.hasShutDown)) {
        return null
      }
      if (
        state.snapshot.phase === "ready_to_install" ||
        state.inFlightCheck ||
        state.inFlightDownload
      ) {
        return null
      }
      if (
        state.lastCheckAt > 0 &&
        nowFn() - state.lastCheckAt < resumeCooldownMs
      ) {
        return null
      }
      return controller.check({ manual: false, trigger: "periodic" })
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

    const controller = createAppUpdaterController(cliplyApp, {
      useDirectGithubCheckForManual: true,
      ...options
    })
    cliplyApp.updaterController = controller
    if (cliplyApp.ipcHandlers) {
      cliplyApp.ipcHandlers.updaterController = controller
    }

    const isDev = process.env.NODE_ENV === "development"

    app.whenReady().then(() => {
      if (cliplyApp.isQuitting || cliplyApp.hasShutDown) return

      cliplyApp.startupUpdateTimer = setTimeout(() => {
        cliplyApp.startupUpdateTimer = null
        if (!cliplyApp.isQuitting && !isDev) {
          controller
            .check({ manual: false, trigger: "startup" })
            .catch((error) => {
              console.error("Startup update check failed:", error)
            })
        }
      }, 3000)
      if (typeof cliplyApp.startupUpdateTimer.unref === "function") {
        cliplyApp.startupUpdateTimer.unref()
      }

      cliplyApp.setupPeriodicUpdateChecks()

      const { powerMonitor } = electron
      if (powerMonitor && typeof powerMonitor.on === "function") {
        cliplyApp.resumeUpdateHandler = () => {
          if (!cliplyApp.isQuitting && !isDev) {
            Promise.resolve(controller.handleSystemResume()).catch((error) => {
              console.error("Resume update check failed:", error)
            })
          }
        }
        powerMonitor.on("resume", cliplyApp.resumeUpdateHandler)
      }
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
  detectMacCodeSigned,
  compareSemver,
  parseVersionFromRedirectLocation,
  fetchLatestGithubReleaseVersion,
  buildReleaseUrls,
  isMissingReleaseFeedError,
  classifyAppUpdateError
}
