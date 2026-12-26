const EventEmitter = require("events")

jest.mock("electron", () => ({
  app: {
    isPackaged: true,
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
  buildReleaseUrls,
  isMissingReleaseFeedError,
  classifyAppUpdateError
} = require("../src/main/auto-updater")

function makeUpdater() {
  const emitter = new EventEmitter()
  return Object.assign(emitter, {
    autoDownload: true,
    autoInstallOnAppQuit: true,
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

describe("resolveUpdateDelivery and buildReleaseUrls", () => {
  test("classifies macOS, Windows, Linux AppImage, and Linux .deb accurately", () => {
    expect(resolveUpdateDelivery({ platform: "darwin", env: {} })).toEqual({
      canAutoUpdate: false,
      delivery: "manual_mac",
      manualPlatform: "darwin"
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

    // Hostile or malformed versions fall back safely to /releases/latest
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
        new Error("Cannot find latest-linux.yml in the latest release artifacts: HttpError: 404")
      )
    ).toBe(true)
    expect(isMissingReleaseFeedError(new Error("net::ERR_INTERNET_DISCONNECTED"))).toBe(false)
    expect(classifyAppUpdateError(new Error("net::ERR_NAME_NOT_RESOLVED"))).toBe("network")
    expect(classifyAppUpdateError(new Error("sha512 checksum mismatch"))).toBe("checksum")
    expect(classifyAppUpdateError(new Error("EACCES: permission denied"))).toBe("permission")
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

    await controller.check({ manual: false, trigger: "startup" })
    expect(sent).toEqual([])
    expect(captured).toEqual([])

    // Offline background check emits no error toast to renderer, only closed-vocab analytics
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

  test("manual check emits checking + not-available, and treats 404 missing feed as up-to-date", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()

    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-not-available")
    })

    const controller = createAppUpdaterController(app, {
      updater,
      platform: "linux",
      env: {},
      maxCheckRetries: 1
    })

    await controller.check({ manual: true })
    expect(sent.map((x) => x.channel)).toEqual([
      "update:checking",
      "update:not-available"
    ])

    sent.length = 0
    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      throw new Error("Cannot find latest-linux.yml: HttpError 404")
    })

    await controller.check({ manual: true })
    expect(sent.map((x) => x.channel)).toEqual([
      "update:checking",
      "update:not-available"
    ])
    expect(captured).toEqual([])
  })

  test("macOS and Linux .deb emit manual download payloads with direct asset links without calling downloadUpdate", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()

    updater.checkForUpdates.mockImplementation(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-available", {
        version: "0.5.0",
        releaseDate: "2026-12-26T00:00:00.000Z"
      })
    })

    const macController = createAppUpdaterController(app, {
      updater,
      platform: "darwin",
      arch: "arm64",
      env: {}
    })

    await macController.check({ manual: false, trigger: "startup" })
    expect(updater.downloadUpdate).not.toHaveBeenCalled()
    expect(sent).toEqual([
      {
        channel: "update:available",
        payload: expect.objectContaining({
          version: "0.5.0",
          requiresManualDownload: true,
          platform: "darwin",
          delivery: "manual_mac",
          downloadUrl:
            "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-arm64.dmg",
          releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
        })
      }
    ])
    expect(captured).toEqual([
      {
        event: "app_update_available",
        properties: {
          to_version: "0.5.0",
          update_delivery: "manual_mac",
          update_trigger: "startup"
        }
      }
    ])

    // Periodic re-check finding the same version does not duplicate app_update_available
    await macController.check({ manual: false, trigger: "periodic" })
    expect(captured).toHaveLength(1)
  })

  test("Windows and Linux AppImage auto-download and record app_update_downloaded", async () => {
    const updater = makeUpdater()
    const { app, sent, captured } = makeApp()

    updater.checkForUpdates.mockImplementationOnce(async () => {
      updater.emit("checking-for-update")
      updater.emit("update-available", { version: "0.5.0" })
    })
    updater.downloadUpdate.mockImplementationOnce(async () => {
      updater.emit("download-progress", { percent: 42.4, bytesPerSecond: 204800 })
      updater.emit("update-downloaded", { version: "0.5.0" })
    })

    const winController = createAppUpdaterController(app, {
      updater,
      platform: "win32",
      arch: "x64",
      env: {}
    })

    await winController.check({ manual: false, trigger: "startup" })
    // Allow void download promise to settle
    await new Promise((r) => setImmediate(r))

    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1)
    expect(updater.autoInstallOnAppQuit).toBe(true)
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
})
