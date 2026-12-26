const EventEmitter = require("events")

jest.mock("electron", () => ({
  app: {
    isPackaged: true,
    getVersion: jest.fn(() => "0.4.1"),
    whenReady: jest.fn(() => Promise.resolve())
  }
}))

jest.mock("electron-updater", () => {
  const EventEmitterModule = require("events")
  const fake = Object.assign(new EventEmitterModule(), {
    checkForUpdates: jest.fn(),
    downloadUpdate: jest.fn(),
    quitAndInstall: jest.fn(),
    checkForUpdatesAndNotify: jest.fn()
  })
  return { autoUpdater: fake }
})

const {
  createAppUpdaterController,
  resolveUpdateDelivery,
  detectMacCodeSigned,
  compareSemver,
  parseVersionFromRedirectLocation,
  buildReleaseUrls,
  isMissingReleaseFeedError,
  classifyAppUpdateError
} = require("../src/main/auto-updater")

function makeUpdater() {
  const emitter = new EventEmitter()
  return Object.assign(emitter, {
    autoDownload: true,
    autoInstallOnAppQuit: false,
    verifyUpdateCodeSignature: true,
    checkForUpdatesAndNotify: jest.fn(),
    checkForUpdates: jest.fn(async () => {
      emitter.emit("checking-for-update")
    }),
    downloadUpdate: jest.fn(async () => {}),
    quitAndInstall: jest.fn()
  })
}

function makeApp() {
  const sent = []
  const captured = []
  return {
    sent,
    captured,
    app: {
      version: "0.4.1",
      isQuitting: false,
      mainWindow: {
        isDestroyed: () => false,
        webContents: {
          send: (channel, payload) => sent.push({ channel, payload })
        }
      },
      services: {
        analytics: {
          capture: (event, properties) =>
            captured.push({ event, properties })
        }
      }
    }
  }
}

describe("semver, redirect parsing, and signature detection", () => {
  test("compares stable and prerelease semver tags accurately", () => {
    expect(compareSemver("0.5.0", "0.4.1")).toBeGreaterThan(0)
    expect(compareSemver("0.4.1", "0.4.1")).toBe(0)
    expect(compareSemver("0.4.0", "0.4.1")).toBeLessThan(0)
    expect(compareSemver("0.5.0", "0.5.0-beta.1")).toBeGreaterThan(0)
    expect(compareSemver("0.5.0-beta.2", "0.5.0-beta.1")).toBeGreaterThan(0)
  })

  test("extracts clean semver from GitHub /releases/latest redirect locations", () => {
    expect(
      parseVersionFromRedirectLocation(
        "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
      )
    ).toBe("0.5.0")
    expect(
      parseVersionFromRedirectLocation(
        "https://github.com/Cliply/Cliply/releases"
      )
    ).toBeNull()
  })

  test("detects Apple Developer ID signature vs ad-hoc signature", async () => {
    const adhocExec = (_bin, _args, _opts, cb) =>
      cb(
        null,
        "",
        "Executable=/Applications/Cliply.app/Contents/MacOS/Cliply\nSignature=adhoc\nTeamIdentifier=not set"
      )
    await expect(
      detectMacCodeSigned({
        platform: "darwin",
        isPackaged: true,
        execPath: "/Applications/Cliply.app/Contents/MacOS/Cliply",
        execFileFn: adhocExec,
        useCache: false
      })
    ).resolves.toBe(false)

    const devIdExec = (_bin, _args, _opts, cb) =>
      cb(
        null,
        "",
        "Executable=/Applications/Cliply.app/Contents/MacOS/Cliply\nAuthority=Developer ID Application: Cliply (TEAM123456)\nTeamIdentifier=TEAM123456"
      )
    await expect(
      detectMacCodeSigned({
        platform: "darwin",
        isPackaged: true,
        execPath: "/Applications/Cliply.app/Contents/MacOS/Cliply",
        execFileFn: devIdExec,
        useCache: false
      })
    ).resolves.toBe(true)
  })
})

describe("resolveUpdateDelivery and buildReleaseUrls", () => {
  test("classifies signed/unsigned macOS, Windows, Linux AppImage, and Linux .deb accurately", () => {
    expect(
      resolveUpdateDelivery({
        platform: "darwin",
        env: {},
        macCodeSigned: false
      })
    ).toEqual({
      canAutoUpdate: false,
      delivery: "manual_mac",
      manualPlatform: "darwin"
    })
    expect(
      resolveUpdateDelivery({
        platform: "darwin",
        env: {},
        macCodeSigned: true
      })
    ).toEqual({
      canAutoUpdate: true,
      delivery: "auto",
      manualPlatform: null
    })
    expect(resolveUpdateDelivery({ platform: "win32", env: {} })).toEqual({
      canAutoUpdate: true,
      delivery: "auto",
      manualPlatform: null
    })
    expect(
      resolveUpdateDelivery({
        platform: "linux",
        env: { APPIMAGE: "/home/user/Cliply.AppImage" }
      })
    ).toEqual({
      canAutoUpdate: true,
      delivery: "auto",
      manualPlatform: null
    })
    expect(resolveUpdateDelivery({ platform: "linux", env: {} })).toEqual({
      canAutoUpdate: false,
      delivery: "manual_deb",
      manualPlatform: "linux-deb"
    })
  })

  test("builds direct 1-click .dmg and .deb asset links for valid semver tags", () => {
    expect(
      buildReleaseUrls("0.5.0", {
        platform: "darwin",
        arch: "arm64",
        delivery: "manual_mac"
      })
    ).toEqual({
      downloadUrl:
        "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-arm64.dmg",
      releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
    })

    expect(
      buildReleaseUrls("v0.5.0", {
        platform: "linux",
        arch: "x64",
        delivery: "manual_deb"
      })
    ).toEqual({
      downloadUrl:
        "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-amd64.deb",
      releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
    })

    expect(
      buildReleaseUrls("../../evil", {
        platform: "darwin",
        delivery: "manual_mac"
      })
    ).toEqual({
      downloadUrl: "https://github.com/Cliply/Cliply/releases/latest",
      releasePageUrl: "https://github.com/Cliply/Cliply/releases/latest"
    })
  })

  test("detects missing channel feeds and classifies updater errors", () => {
    expect(
      isMissingReleaseFeedError(
        new Error(
          "Cannot find latest-linux.yml in the latest release artifacts: HttpError: 404"
        )
      )
    ).toBe(true)
    expect(
      isMissingReleaseFeedError(new Error("net::ERR_INTERNET_DISCONNECTED"))
    ).toBe(false)
    expect(
      classifyAppUpdateError(new Error("net::ERR_NAME_NOT_RESOLVED"))
    ).toBe("network")
    expect(
      classifyAppUpdateError(new Error("sha512 checksum mismatch"))
    ).toBe("checksum")
    expect(classifyAppUpdateError(new Error("EACCES: permission denied"))).toBe(
      "permission"
    )
  })
})

describe("createAppUpdaterController", () => {
  test("preserves checkForUpdatesAndNotify method and stays silent on background up-to-date and offline checks", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()
    const originalMethod = updater.checkForUpdatesAndNotify

    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-not-available")
    })

    const controller = createAppUpdaterController(app, {
      updater,
      platform: "win32",
      maxCheckRetries: 1
    })

    expect(updater.checkForUpdatesAndNotify).toBe(originalMethod)
    expect(updater.autoDownload).toBe(false)
    expect(updater.autoInstallOnAppQuit).toBe(true)

    await controller.check({ manual: false, trigger: "startup" })
    expect(sent).toEqual([])
    expect(captured).toEqual([])

    updater.checkForUpdates.mockRejectedValueOnce(
      new Error("net::ERR_INTERNET_DISCONNECTED")
    )
    await controller.check({ manual: false, trigger: "periodic" })
    expect(sent).toEqual([])
    expect(captured).toEqual([
      {
        event: "app_update_failed",
        properties: {
          update_stage: "check",
          update_trigger: "periodic",
          app_update_error: "network"
        }
      }
    ])
  })

  test("Linux .deb bypasses inactive AppImageUpdater via lightweight GitHub redirect check", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()
    const httpClient = {
      getRedirectLocation: jest
        .fn()
        .mockResolvedValueOnce(
          "https://github.com/Cliply/Cliply/releases/tag/v0.4.1"
        )
        .mockResolvedValueOnce(
          "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
        )
    }

    const controller = createAppUpdaterController(app, {
      updater,
      platform: "linux",
      arch: "x64",
      env: {},
      currentVersion: "0.4.1",
      httpClient,
      maxCheckRetries: 1
    })

    // Up-to-date manual check on .deb
    await controller.check({ manual: true })
    expect(updater.checkForUpdates).not.toHaveBeenCalled()
    expect(sent.map((x) => x.channel)).toEqual([
      "update:checking",
      "update:not-available"
    ])

    // Newer version available on .deb
    sent.length = 0
    await controller.check({ manual: false, trigger: "periodic" })
    expect(sent).toEqual([
      {
        channel: "update:available",
        payload: expect.objectContaining({
          version: "0.5.0",
          requiresManualDownload: true,
          platform: "linux-deb",
          delivery: "manual_deb",
          downloadUrl:
            "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-amd64.deb",
          releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
        })
      }
    ])
    expect(controller.getState()).toMatchObject({
      phase: "manual_available",
      info: expect.objectContaining({
        version: "0.5.0",
        delivery: "manual_deb"
      })
    })
    expect(captured).toEqual([
      {
        event: "app_update_available",
        properties: {
          to_version: "0.5.0",
          update_delivery: "manual_deb",
          update_trigger: "periodic"
        }
      }
    ])
  })

  test("unsigned macOS offers direct .dmg while Developer-ID signed macOS uses Squirrel.Mac auto-update", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()

    const unsignedMac = createAppUpdaterController(app, {
      updater,
      platform: "darwin",
      arch: "arm64",
      env: {},
      macCodeSigned: false,
      currentVersion: "0.4.1",
      httpClient: {
        getRedirectLocation: jest.fn(
          async () => "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
        )
      }
    })

    await unsignedMac.check({ manual: false, trigger: "startup" })
    expect(updater.downloadUpdate).not.toHaveBeenCalled()
    expect(sent[0].payload).toMatchObject({
      version: "0.5.0",
      requiresManualDownload: true,
      delivery: "manual_mac",
      downloadUrl:
        "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-arm64.dmg"
    })
    expect(captured).toHaveLength(1)

    // Signed macOS switches seamlessly to Squirrel.Mac in-place auto-download
    sent.length = 0
    captured.length = 0
    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-available", { version: "0.5.0" })
    })
    updater.downloadUpdate.mockImplementationOnce(async () => {
      updater.emit("update-downloaded", { version: "0.5.0" })
    })

    const signedMac = createAppUpdaterController(app, {
      updater,
      platform: "darwin",
      arch: "arm64",
      env: {},
      macCodeSigned: true
    })

    await signedMac.check({ manual: false, trigger: "startup" })
    await new Promise((r) => setImmediate(r))

    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1)
    expect(signedMac.getState()).toMatchObject({
      phase: "ready_to_install",
      info: expect.objectContaining({
        version: "0.5.0",
        delivery: "auto"
      })
    })
  })

  test("Windows auto-downloads and tracks authoritative ready_to_install snapshot", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()

    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-available", { version: "0.5.0" })
    })
    updater.downloadUpdate.mockImplementationOnce(async () => {
      updater.emit("download-progress", {
        percent: 42.4,
        bytesPerSecond: 204800
      })
      updater.emit("update-downloaded", { version: "0.5.0" })
    })

    const winController = createAppUpdaterController(app, {
      updater,
      platform: "win32",
      arch: "x64",
      env: {}
    })

    await winController.check({ manual: false, trigger: "startup" })
    await new Promise((r) => setImmediate(r))

    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1)
    expect(winController.getState().phase).toBe("ready_to_install")
    expect(sent.map((x) => x.channel)).toEqual([
      "update:available",
      "update:download-progress",
      "update:downloaded"
    ])
    expect(captured).toEqual([
      {
        event: "app_update_available",
        properties: {
          to_version: "0.5.0",
          update_delivery: "auto",
          update_trigger: "startup"
        }
      },
      {
        event: "app_update_downloaded",
        properties: {
          to_version: "0.5.0",
          update_trigger: "startup"
        }
      }
    ])
  })

  test("signed macOS waits for native Squirrel.Mac ShipIt staging before marking ready_to_install", async () => {
    const updater = makeUpdater()
    const nativeUpdater = new EventEmitter()
    updater.nativeUpdater = nativeUpdater
    updater.squirrelDownloadedUpdate = false

    const { app, sent } = makeApp()

    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-available", { version: "0.5.0" })
    })
    updater.downloadUpdate.mockImplementationOnce(async () => {
      // MacUpdater emits update-downloaded before Squirrel.Mac finishes unzipping
      updater.emit("update-downloaded", { version: "0.5.0" })
    })

    const macController = createAppUpdaterController(app, {
      updater,
      platform: "darwin",
      arch: "arm64",
      macCodeSigned: true
    })

    await macController.check({ manual: false, trigger: "startup" })
    await new Promise((r) => setImmediate(r))

    // Still waiting on nativeUpdater ShipIt staging
    expect(macController.getState().phase).toBe("downloading")
    expect(sent.map((x) => x.channel)).toEqual(["update:available"])

    // Once Squirrel.Mac finishes staging, ready_to_install fires cleanly
    updater.squirrelDownloadedUpdate = true
    nativeUpdater.emit("update-downloaded")
    await new Promise((r) => setImmediate(r))

    expect(macController.getState().phase).toBe("ready_to_install")
    expect(sent.map((x) => x.channel)).toEqual([
      "update:available",
      "update:downloaded"
    ])
  })

  test("handleSystemResume throttles laptop wake checks to cooldown window and skips once staged", async () => {
    const updater = makeUpdater()
    const { app } = makeApp()
    let now = 1_000_000

    updater.checkForUpdates.mockImplementation(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-not-available")
    })

    const controller = createAppUpdaterController(app, {
      updater,
      platform: "win32",
      nowFn: () => now,
      resumeCooldownMs: 4 * 60 * 60 * 1000
    })

    await controller.check({ manual: false, trigger: "startup" })
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)

    // Waking 30 minutes later skips redundant check
    now += 30 * 60 * 1000
    expect(controller.handleSystemResume()).toBeNull()
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)

    // Waking 5 hours later triggers silent background check
    now += 5 * 60 * 60 * 1000
    await controller.handleSystemResume()
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
  })
})
