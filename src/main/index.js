// load env vars in dev
if (process.env.NODE_ENV !== "production") {
  require("dotenv").config()
}

const { app, BrowserWindow, shell, dialog } = require("electron")
const { autoUpdater } = require("electron-updater")
const path = require("path")
const isDev = process.env.NODE_ENV === "development"

// import services
const CookieManager = require("./services/cookie-manager")
const { YtdlpEngine } = require("./services/ytdlp-engine")
const { YtdlpUpdater } = require("./services/ytdlp-updater")
const { PotInstaller } = require("./services/pot-installer")
const { SettingsStore } = require("./services/settings-store")
const { Analytics } = require("./services/analytics")
const IPCHandlers = require("./ipc-handlers")
const {
  describeError,
  getAppVersion,
  isFirstLaunch
} = require("./utils/analytics-helpers")
const { createMenu } = require("./menu")
const {
  setupAutoUpdater,
  checkForUpdatesWithRetry,
  downloadUpdateWithRetry,
  setupPeriodicUpdateChecks
} = require("./auto-updater")
const {
  giveYouTubeEmbedsAReferer,
  createWindow,
  loadApplication,
  onWindowClosed,
  getAppIcon
} = require("./window")

// let the user get their first download going before we check for updates
const UPDATE_CHECK_DELAY_MS = 90 * 1000
const ENGINE_BUSY_DELAY_MS = 30 * 1000
const ENGINE_RETRY_DELAYS_MS = [60 * 1000, 5 * 60 * 1000]
const ENGINE_TRANSIENT_FAILURES = new Set(["check-failed", "download-failed", "swap-failed"])

// what getAppVersion() reports when it cannot read package.json. persisting it
// would poison the launch after this one: it comes back as previous_version,
// where the version grammar rejects it and the property is dropped
const UNKNOWN_VERSION = "unknown"

// how long a drain may hold the quit open. two seconds is a batch leaving on a
// working connection; past that the events are worth less than the wait
const QUIT_FLUSH_TIMEOUT_MS = 2000

// and how long the download history may. one rename is milliseconds, so this
// is not a budget but a stop: past it the history is stuck on something, and a
// user holding a closed window is paying for a row's wording
const QUIT_HISTORY_TIMEOUT_MS = 2000

// Busy checks are deferred work, not failed updates.
const ENGINE_NON_FAILURE_REASONS = new Set(["up-to-date", "completed", "busy", "cancelled"])

class CliplyApp {
  constructor() {
    this.mainWindow = null
    this.services = {}
    this.ipcHandlers = null
    this.isQuitting = false
    // set once the shutdown drain has run, so the quit it re-issues is not
    // cancelled a second time
    this.hasShutDown = false
    // the 12-hour update-check interval, held so the quit can clear it
    this.periodicUpdateTimer = null
    this.engineUpdateTimer = null
    this.engineUpdateChecking = false
    this.engineUpdateRetries = 0

    // update handling
    this.updateState = {
      lastCheckTime: null,
      isCheckingForUpdates: false
    }

    // bind methods
    this.createWindow = this.createWindow.bind(this)
    this.onWindowClosed = this.onWindowClosed.bind(this)
    this.onBeforeQuit = this.onBeforeQuit.bind(this)
  }

  // init the app
  async initialize() {
    try {
      await this.validateEnvironment()
      this.checkSupportedArchitecture()

      // set app properties
      app.setName("Cliply")
      // Electron reads its version from package.json; there is no setVersion API.

      // init services
      await this.initializeServices()

      // setup app event handlers
      this.setupAppEvents()

      // create menu. after ready, because the menu is labelled from
      // app.getLocale(), which answers with an empty string before it - and
      // services can finish first on a fast machine
      await app.whenReady()
      this.configureMacAboutPanel()
      this.createMenu()

      // setup auto-updater in production
      if (!isDev) {
        this.setupAutoUpdater()
      }
    } catch (error) {
      console.error("Failed to initialize Cliply Desktop:", error)
      dialog.showErrorBox(
        "Initialization Error",
        `Failed to start Cliply Desktop:\n\n${error.message}`
      )
      app.quit()
    }
  }

  // validate environment
  async validateEnvironment() {
    try {
      // basic validation
    } catch (error) {
      console.error("Environment validation failed:", error)
      throw error
    }
  }

  // Intel Macs are unsupported: the bundled FFmpeg is arm64-only, so a
  // download would eventually fail with a cryptic "ffmpeg exited with code N"
  // instead we exit early with a clear message.
  checkSupportedArchitecture() {
    if (process.platform !== "darwin") return
    if (process.arch === "arm64") return

    const message = "Cliply requires an Apple Silicon Mac (M1, M2, M3, or later)."
    const detail =
      "Intel-based Macs aren't supported by this build. " +
      "The bundled video engine is compiled for Apple Silicon only. " +
      "You can follow Intel support progress on our GitHub issues."

    console.error(`${message} Detected arch: ${process.arch}`)
    dialog.showErrorBox(message, detail)
    app.exit(1)
  }

  // init services
  async initializeServices() {
    try {
      const isUnpackagedElectron =
        app?.isPackaged === false &&
        typeof process.resourcesPath === "string" &&
        process.resourcesPath.includes(`${path.sep}node_modules${path.sep}electron${path.sep}`)
      const resourcesPath =
        isDev || isUnpackagedElectron
          ? path.join(__dirname, "..", "..")
          : process.resourcesPath

      // one settings store for the whole main process. ipc-handlers falls back
      // to constructing its own when the bag does not carry one, and two of
      // them means two install id mints racing over the same file - so it is
      // built here, before anything that reads it
      this.services.settingsStore = new SettingsStore()

      // analytics - one exit point for all telemetry. first, so that everything
      // below it can report, and awaited, so nothing captures into a service
      // that has not read the opt-out yet
      this.services.analytics = new Analytics({
        settingsStore: this.services.settingsStore
      })
      await this.services.analytics.init()

      // init cookie manager
      this.services.cookieManager = new CookieManager()
      await this.services.cookieManager.initialize()

      // init the yt-dlp engine - every download flow runs on the binary
      this.services.ytdlpEngine = new YtdlpEngine({
        resourcesPath,
        cookieManager: this.services.cookieManager
      })
      this.services.ytdlpUpdater = new YtdlpUpdater({
        engine: this.services.ytdlpEngine
      })

      // an install that was refused before is still refused now - the block
      // follows the connection, not the session - so the escalation is read
      // back before the first operation rather than rediscovered by failing
      // again. the store expires it on its own after a week, so a stale `true`
      // never survives here as one
      this.services.ytdlpEngine.setPotEnabled(
        await this.services.settingsStore.isPotEnabled()
      )

      // nothing is fetched here - it is built now and asked for later, by the
      // first refusal that finds the payload missing
      this.services.potInstaller = new PotInstaller({
        engine: this.services.ytdlpEngine
      })

      this.notePotEnvironment()

      // make sure userData holds a runnable binary before anything needs it
      const seeded = await this.services.ytdlpUpdater.seed()
      console.log("yt-dlp engine:", this.services.ytdlpEngine.getBinaryPath(), seeded)

      // whatever the seed decided, the version it reports is the engine this
      // session runs on - and the probe happens once, so this is the only
      // chance to hand it on. a refusal reports no version at all, which both
      // consumers ignore rather than storing
      this.noteEngineVersion(seeded.version)

      if (seeded.seeded) {
        this.services.analytics.capture("engine_seeded", {
          reason: seeded.reason,
          engine_version: seeded.version
        })
      }

      // init ipc handlers
      this.autoUpdater = autoUpdater
      this.services.reportEngineUpdate = (result) => this.reportEngineUpdate(result)
      this.ipcHandlers = new IPCHandlers(this.services, this.autoUpdater)

      this.scheduleEngineUpdate(UPDATE_CHECK_DELAY_MS)
    } catch (error) {
      console.error("Service initialization failed:", error)
      throw error
    }
  }

  /**
   * tell analytics what this install could mint a PO token with
   *
   * both answers are read from the engine rather than passed in, because the
   * engine is what actually decides: it is the same two lookups buildCommonArgs
   * gates the flags on, so what is reported is what was used rather than a
   * second opinion about it.
   */
  notePotEnvironment() {
    this.services.analytics.setPotEnvironment({
      denoPresent: Boolean(this.services.ytdlpEngine.getDenoPath()),
      potProvider: Boolean(this.services.ytdlpEngine.getPotPaths())
    })
  }

  /**
   * pass a freshly probed engine version to everything that shows it
   *
   * the engine service is where this lives. analytics is a consumer of it and
   * not its home: the user can switch telemetry off, and the menu and the
   * issue report still have to be able to say what is running when they do.
   *
   * @param {string} version - what the seed or the update probed, if anything
   */
  noteEngineVersion(version) {
    const shown = this.services.ytdlpEngine.getKnownVersion()

    this.services.ytdlpEngine.rememberVersion(version)
    this.services.analytics.setEngineVersion(version)

    // the menu was built from whatever we knew at startup, and an update lands
    // long after that. a menu item's label is copied into the native menu when
    // the item is inserted - there is no delegate that reads it back - so the
    // only way to correct the line is to build the menu again.
    if (this.menu && this.services.ytdlpEngine.getKnownVersion() !== shown) {
      this.createMenu()
    }
  }

  // One timer for deferred work; neither busy sessions nor retries accumulate timers.
  scheduleEngineUpdate(delay) {
    clearTimeout(this.engineUpdateTimer)
    this.engineUpdateTimer = null
    if (this.isQuitting || this.hasShutDown) return

    this.engineUpdateTimer = setTimeout(() => {
      this.engineUpdateTimer = null
      void this.checkForEngineUpdate()
    }, delay)
    this.engineUpdateTimer.unref()
  }

  /** Run a check without competing with downloads or overlapping another check. */
  async checkForEngineUpdate() {
    if (this.isQuitting || this.hasShutDown || this.engineUpdateChecking) return
    clearTimeout(this.engineUpdateTimer)
    this.engineUpdateTimer = null

    // Include queued downloads and retry delays, which may hold no engine
    // read lease yet. The updater's gate remains the final, atomic safeguard.
    if (this.ipcHandlers?.runner?.size > 0) {
      this.scheduleEngineUpdate(ENGINE_BUSY_DELAY_MS)
      return
    }

    this.engineUpdateChecking = true
    try {
      let result
      try {
        result = await this.services.ytdlpUpdater.checkForUpdate()
      } catch (error) {
        // the check threw rather than reporting - probeVersion rejecting, a
        // rename that could not be recovered. an install that cannot even ask
        // whether its engine is stale is the silent degradation this event
        // exists to surface, and nothing else in the pipeline says so
        //
        // read through describeError, because `.message` is a property access
        // and a getter can throw - here, inside the catch, where the event this
        // is trying to send is what pays for it. nothing thrown at all is still
        // absence, which is what the omitted property says
        const message = error ? describeError(error) : null

        console.warn("yt-dlp update check failed:", message)
        result = { reason: "check-rejected", error: message }
      }

      this.reportEngineUpdate(result)
      if (result?.reason === "busy") {
        this.scheduleEngineUpdate(ENGINE_BUSY_DELAY_MS)
      } else if (ENGINE_TRANSIENT_FAILURES.has(result?.reason)) {
        const delay = ENGINE_RETRY_DELAYS_MS[this.engineUpdateRetries]
        if (delay !== undefined) {
          this.engineUpdateRetries += 1
          this.scheduleEngineUpdate(delay)
        }
      } else {
        this.engineUpdateRetries = 0
      }
    } finally {
      this.engineUpdateChecking = false
    }
  }

  /**
   * turn an update check's result into at most one event
   *
   * Shared by the background check and download-triggered engine repairs.
   *
   * @param {Object} result - what checkForUpdate() returned
   */
  reportEngineUpdate(result) {
    if (!result) return

    // Also refresh after a rollback or a no-op check. Seeding during repair
    // can change the runnable version without producing updated:true.
    this.noteEngineVersion(result.to)

    if (result.updated) {
      this.services.analytics.capture("engine_updated", {
        // a probe that failed leaves no from-version. absence says that,
        // where a null pretends there was a value to send
        ...(result.from ? { from_version: result.from } : {}),
        to_version: result.to
      })
      return
    }

    if (!result.reason || ENGINE_NON_FAILURE_REASONS.has(result.reason)) return

    this.services.analytics.capture("engine_update_failed", {
      update_reason: result.reason,
      ...(result.error ? { error_message: result.error } : {})
    })
  }

  setupAutoUpdater() {
    return setupAutoUpdater(this)
  }

  checkForUpdatesWithRetry(maxRetries) {
    return checkForUpdatesWithRetry(maxRetries)
  }

  downloadUpdateWithRetry(maxRetries) {
    return downloadUpdateWithRetry(maxRetries)
  }

  setupPeriodicUpdateChecks() {
    return setupPeriodicUpdateChecks(this)
  }

  // setup app event handlers
  setupAppEvents() {
    // app ready
    app.whenReady().then(() => {
      this.createWindow()
      this.reportLaunch()
      void this.promptMoveToApplicationsIfRunningFromDmg()

      // macos: re-create window when dock icon clicked
      app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          this.createWindow()
        }
      })
    })

    // all windows closed
    app.on("window-all-closed", () => {
      // macos: keep app running when all windows closed, unless a quit drain or
      // update handoff has already closed the window on the way out
      if (
        process.platform !== "darwin" ||
        Boolean(global.isUpdating) ||
        this.hasShutDown
      ) {
        app.quit()
      }
    })

    // before quit
    app.on("before-quit", this.onBeforeQuit)

    // second instance
    app.on("second-instance", () => {
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) this.mainWindow.restore()
        this.mainWindow.focus()
      }
    })

    // web contents security
    app.on("web-contents-created", (event, contents) => {
      // prevent navigation to external urls
      contents.on("will-navigate", (event, navigationUrl) => {
        try {
          const parsedUrl = new URL(navigationUrl)
          if (isDev && parsedUrl.origin === "http://localhost:5173") {
            return
          }
          if (!isDev && parsedUrl.protocol === "file:") {
            return
          }
        } catch {
          /* fall through to preventDefault */
        }
        event.preventDefault()
      })

      // prevent new window creation
      contents.setWindowOpenHandler(({ url }) => {
        try {
          const parsed = new URL(url)
          if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            Promise.resolve(shell.openExternal(parsed.href)).catch(() => {})
          }
        } catch {
          /* refuse malformed or non-http(s) URLs */
        }
        return { action: "deny" }
      })
    })
  }

  /**
   * send app_launched, then record this version for the next launch to read.
   *
   * the stored version has to be read before it is overwritten - that ordering
   * is the whole of what makes previous_version meaningful, and it is how an
   * upgrade becomes visible in the data.
   */
  /**
   * does this install currently hold a signed-in youtube jar?
   *
   * never throws: a launch report is not worth losing over a dimension, and an
   * unreadable jar is a false rather than a missing answer - it is not signed
   * in either way.
   *
   * @returns {boolean}
   */
  cookiesSignedIn() {
    try {
      return Boolean(this.services.cookieManager?.hasValidCookies())
    } catch {
      return false
    }
  }

  reportLaunch() {
    return this.services.settingsStore
      .readAll()
      .then((settings) => {
        const previousVersion = settings.last_version

        this.services.analytics.capture("app_launched", {
          is_first_launch: isFirstLaunch(),
          // spread rather than `|| null`: a first launch genuinely has no
          // previous version, and absence says that where a null pretends
          // there was a value to send
          ...(previousVersion ? { previous_version: previousVersion } : {}),
          /**
           * how many installs actually have working cookies, asked once a
           * launch.
           *
           * cookies_imported answers "who imported, ever" - a one-off event
           * that never expires, so a jar youtube rotated out three weeks ago
           * still counts as an import forever. This is the standing figure:
           * of the installs running today, what share are signed in right now.
           * The gap between the two is the re-import problem, and without this
           * event there is no way to see it.
           */
          cookies_signed_in: this.cookiesSignedIn()
        })

        const version = getAppVersion()

        if (!version || version === UNKNOWN_VERSION) {
          return
        }

        return this.services.settingsStore.writeSettings({
          last_version: version
        })
      })
      .catch(() => {
        // a settings read or write failure must never stop the app launching
      })
  }

  giveYouTubeEmbedsAReferer() {
    return giveYouTubeEmbedsAReferer(this)
  }

  createWindow() {
    return createWindow(this)
  }

  loadApplication() {
    return loadApplication(this)
  }

  onWindowClosed() {
    return onWindowClosed(this)
  }

  /**
   * handle before quit
   *
   * electron does not await an async before-quit listener: it carries on
   * tearing the process down the moment this returns at its first await, which
   * is before a batched analytics flush has left the machine. so the first pass
   * cancels the quit, drains, and quits again - the second pass sees the flag
   * and lets it through.
   * @param {Object} [event] - electron's before-quit event
   */
  async onBeforeQuit(event) {
    // the quit we re-issued below (or pre-drained before Squirrel.Mac's
    // quitAndInstall called [NSApp terminate:nil]), arriving back here:
    // never call event.preventDefault() once pre-drained, or Cocoa cancels
    // Squirrel.Mac's relaunch termination and leaves ShipIt waiting on our PID.
    if (this.hasShutDown || global.updateDrainComplete) {
      this.hasShutDown = true
      this.isQuitting = true
      return
    }

    // A second quit while the first drain is waiting must not bypass it.
    if (event && typeof event.preventDefault === "function") event.preventDefault()
    if (this.quitDrainInProgress) return
    this.quitDrainInProgress = true
    this.ipcHandlers?.localMedia?.freeze()

    // This drain can refuse the quit. Keep downloads and update scheduling
    // operational until it succeeds; neither service can undo its shutdown.
    try {
      if (this.ipcHandlers?.localMedia) await this.ipcHandlers.localMedia.shutdown()
    } catch {
      this.quitDrainInProgress = false
      dialog.showErrorBox("Local media is still stopping", "A local media helper has not stopped. Wait and close the app again.")
      return
    }

    /**
     * installing an update is still a quit, and it is the quit whose last
     * events matter most: it is the boundary between two versions, which is
     * the whole reason previous_version exists. so it drains like any other.
     *
     * what it skips is the teardown that would fight the installer - killing
     * the running downloads and tearing down ipc. cancelling this quit is safe
     * for the installer itself: electron-updater has already spawned it by the
     * time it calls app.quit() (BaseUpdater.quitAndInstall installs first, then
     * quits from a setImmediate), the spawned installer waits on this process
     * to exit, and its own quitAndInstallCalled guard means the second quit
     * below cannot start a second install.
     */
    const installing = Boolean(global.isUpdating)

    this.isQuitting = true
    // Freeze admission before the engine, with no await between them. A
    // completed download must not give queued work a slot in a frozen engine.
    if (!installing) this.freezeDownloadQueue()
    clearTimeout(this.engineUpdateTimer)
    this.engineUpdateTimer = null
    // Abort staging only after downloads have been cancelled: releasing its
    // gate earlier could wake a waiting operation.
    this.services.ytdlpEngine?.freeze?.()
    this.services.ytdlpUpdater?.shutdown?.({ abort: false })
    if (this.startupUpdateTimer) {
      clearTimeout(this.startupUpdateTimer)
      this.startupUpdateTimer = null
    }
    if (this.periodicUpdateTimer) {
      clearInterval(this.periodicUpdateTimer)
      this.periodicUpdateTimer = null
    }

    try {
      // update cleanup and the engine shutdown wait both only apply to an
      // ordinary quit - an install-triggered one skips the teardown that
      // would fight the installer, per the comment above
      let shutdownPromise = Promise.resolve()

      if (!installing) {
        this.updateState.isCheckingForUpdates = false

        // an install quit skips this with the rest of the teardown: nothing is
        // being cancelled there, so there is nothing to get in front of, and
        // the rows are marked at the next launch by load() instead
        await this.markDownloadsInterrupted()

        // and now the rows themselves, before the engine shutdown rather than
        // in cleanup() after it. the queued ones settle with nothing spawned;
        // the running ones have their handles cancelled here, which is the same
        // kill the shutdown would have sent, and every process that exists by
        // then is in the snapshot awaitShutdown waits on below
        this.cancelDownloads()
        this.services.ytdlpUpdater?.terminateUpdate?.()

        // kill any running yt-dlp process and actually wait for the tree to
        // exit - partial .part files stay resumable either way, but a wait
        // shorter than the engine's own sigterm->sigkill escalation would let
        // this process quit before that escalation ever fires, orphaning
        // whatever the signal alone did not clean up. runs alongside the
        // analytics flush below rather than after it, so a quit with nothing
        // in flight is not slowed down by a wait that resolves instantly
        if (this.services.ytdlpEngine) {
          shutdownPromise = this.services.ytdlpEngine
            .awaitShutdown()
            .then((cancelled) => {
              if (cancelled > 0) {
                console.log(`cancelled ${cancelled} running download(s) on quit`)
              }
            })
        }
      }

      // batched events are lost if we exit without draining them. capped,
      // because a flush that cannot finish must not leave the app refusing to
      // close - telemetry is never worth that, and least of all when an
      // installer is waiting on this process to go
      let analyticsPromise = Promise.resolve()

      if (this.services.analytics) {
        let flushTimer = null

        analyticsPromise = Promise.race([
          this.services.analytics.flush(),
          new Promise((resolve) => {
            flushTimer = setTimeout(resolve, QUIT_FLUSH_TIMEOUT_MS)
          })
        ]).then(() => {
          // the cap loses the race far more often than it wins it, and a timer
          // left armed behind a won race holds the loop open for two more
          // seconds
          clearTimeout(flushTimer)
        })
      }

      await Promise.all([shutdownPromise, analyticsPromise])

      // cleanup ipc handlers
      if (!installing && this.ipcHandlers) {
        this.ipcHandlers.cleanup()
      }
    } catch (error) {
      console.error("Error during shutdown:", error)
    }

    // outside the try: download/analytics teardown failures retain their existing
    // quit behavior; a failed local process drain returned before reaching here.
    this.hasShutDown = true
    this.quitDrainInProgress = false
    app.quit()

    // On macOS, when Squirrel.Mac has staged an update, Pass 1's quit triggers
    // Squirrel's swizzled applicationShouldTerminate: (which launches ShipIt
    // and enters a one-shot NSTerminateLater latch). If Pass 1's preventDefault()
    // cancelled Cocoa termination, Pass 2's app.quit() (and even Dock -> Quit)
    // can be swallowed by that latch while ShipIt waits on our PID. Close
    // MacUpdater's localhost proxy if still open and arm an unref'd exit(0)
    // failsafe so the fully-drained process always terminates cleanly.
    const activeUpdater = this.autoUpdater || autoUpdater
    const hasStagedMacUpdate =
      Boolean(global.isUpdating) ||
      Boolean(activeUpdater && activeUpdater.squirrelDownloadedUpdate) ||
      Boolean(
        this.updaterController &&
          typeof this.updaterController.getState === "function" &&
          this.updaterController.getState().phase === "ready_to_install"
      )
    if (process.platform === "darwin" && hasStagedMacUpdate) {
      if (
        activeUpdater &&
        activeUpdater.squirrelDownloadedUpdate &&
        typeof activeUpdater.closeServerIfExists === "function"
      ) {
        activeUpdater.closeServerIfExists()
      }
      if (typeof app.exit === "function") {
        const squirrelExitTimer = setTimeout(() => {
          app.exit(0)
        }, 600)
        if (typeof squirrelExitTimer.unref === "function") {
          squirrelExitTimer.unref()
        }
      }
    }
  }

  /**
   * close the download queue, before anything else about the quit happens
   *
   * see freeze in services/download-runner.js for what it does and does not
   * do: no slot is handed on and no new run takes one, and not a single row
   * changes status, so the marking that follows still describes what the user
   * was actually in the middle of.
   */
  freezeDownloadQueue() {
    const runner = this.ipcHandlers && this.ipcHandlers.runner

    if (runner) {
      runner.freeze()
    }
  }

  /**
   * stop every download this app still has, queued ones included
   *
   * ahead of the engine shutdown rather than in the ipc teardown after it. the
   * shutdown wait snapshots the handles that exist when it starts and waits for
   * those to die; a download cancelled later - or, before the freeze above,
   * started later - is a process nothing waits for, which is the orphan the
   * wait was written to prevent.
   */
  cancelDownloads() {
    const runner = this.ipcHandlers && this.ipcHandlers.runner

    if (!runner) {
      return
    }

    const cancelled = runner.cancelAll()

    if (cancelled > 0) {
      console.log(`stopped ${cancelled} download(s) on quit`)
    }
  }

  /**
   * write down what was still running, before anything kills it
   *
   * the cancels that follow settle every live download as `cancelled` a moment
   * before the process goes, and the user would reopen the app to rows they
   * never cancelled. marked first, the history drops those late writes (see
   * upsert in services/download-history.js) and the rows say `interrupted`,
   * which is what happened. so this keeps its place ahead of the shutdown.
   *
   * what it does not keep is the power to stop the quit. it is one rename, and
   * everything after it - the engine shutdown, the analytics drain, the ipc
   * teardown and the second app.quit() - matters more than the wording on a
   * row: a history stuck on a write it will never finish, or one that rejects,
   * costs the marking and nothing else. its own cap, because the analytics one
   * is armed later and would not cover a phase that runs before it.
   *
   * @returns {Promise<void>} settles when the history has been marked, or when
   *   the cap says to stop waiting for it
   */
  async markDownloadsInterrupted() {
    const history = this.ipcHandlers && this.ipcHandlers.history

    if (!history) {
      return
    }

    let historyTimer = null

    try {
      await Promise.race([
        history.interruptLive(),
        new Promise((resolve) => {
          historyTimer = setTimeout(resolve, QUIT_HISTORY_TIMEOUT_MS)
        })
      ])
    } catch (error) {
      // caught here rather than by the shutdown's own catch, which would take
      // the whole teardown down with it
      console.warn(
        "could not mark the running downloads as interrupted:",
        error && error.message
      )
    } finally {
      // a timer left armed behind a won race holds the loop open for two more
      // seconds, which is the thing this cap exists to prevent
      clearTimeout(historyTimer)
    }
  }

  getAppIcon() {
    return getAppIcon()
  }

  configureMacAboutPanel() {
    if (
      process.platform !== "darwin" ||
      typeof app.setAboutPanelOptions !== "function"
    ) {
      return
    }
    try {
      const version = getAppVersion()
      app.setAboutPanelOptions({
        applicationName: "Cliply",
        ...(version && version !== UNKNOWN_VERSION
          ? { applicationVersion: version, version: "" }
          : {}),
        credits:
          "Free & open-source video downloader and local media formatter",
        website: "https://cliply.space"
      })
    } catch {
      // non-fatal native panel metadata
    }
  }

  async promptMoveToApplicationsIfRunningFromDmg(execPath = process.execPath) {
    if (
      process.platform !== "darwin" ||
      !app.isPackaged ||
      process.env.CI ||
      process.env.CLIPLY_SMOKE_USER_DATA ||
      typeof execPath !== "string" ||
      !execPath.startsWith("/Volumes/") ||
      typeof app.isInApplicationsFolder !== "function" ||
      typeof app.moveToApplicationsFolder !== "function"
    ) {
      return false
    }

    try {
      if (app.isInApplicationsFolder()) {
        return false
      }
      const result = await dialog.showMessageBox(this.mainWindow || undefined, {
        type: "question",
        buttons: ["Move to Applications", "Keep Here"],
        defaultId: 0,
        cancelId: 1,
        title: "Move Cliply to Applications",
        message: "Move Cliply to your Applications folder?",
        detail:
          "Cliply is running from a read-only disk image. Moving it to Applications keeps it on your Mac and enables automatic background updates."
      })
      const buttonIndex =
        typeof result === "number" ? result : result && result.response
      if (buttonIndex !== 0) {
        return false
      }
      return Boolean(
        app.moveToApplicationsFolder({
          conflictHandler: (conflictType) =>
            conflictType === "exists" || conflictType === "existsAndRunning"
        })
      )
    } catch (error) {
      console.warn(
        "Move to Applications skipped:",
        error && error.message
      )
      return false
    }
  }

  createMenu() {
    return createMenu(this)
  }
}

// Importing the class for checks must not start a second app or quit Electron.
// In Electron 45+, browser_init / default_app ESM bootstrap sets require.main
// to the internal "electron" module and loads the app entry with module.parent === null.
const isDirectMainEntry =
  process.env.CLIPLY_DISABLE_AUTO_BOOT !== "1" &&
  (require.main === module ||
    (Boolean(process.versions.electron) &&
      (module.parent == null || module.parent.id === "electron")))

if (isDirectMainEntry) {
  require("./services/local-media/preview").registerMediaScheme(require("electron").protocol)
  const gotTheLock = app.requestSingleInstanceLock()

  if (!gotTheLock) {
    console.log("Another instance is already running. Quitting...")
    app.quit()
  } else {
    const cliplyApp = new CliplyApp()
    cliplyApp.initialize()
  }

  process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception:", error)
    dialog.showErrorBox(
      "Unexpected Error",
      `An unexpected error occurred:\n\n${error.message}`
    )
  })

  process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason)
  })
}

module.exports = CliplyApp
