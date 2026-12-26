const { EventEmitter } = require("events")

const mockBrowserWindow = jest.fn()
const mockIpcMain = {
  handle: jest.fn(),
  removeHandler: jest.fn(),
  removeAllListeners: jest.fn(),
  on: jest.fn()
}
const mockMenu = {
  buildFromTemplate: jest.fn((template) => template),
  setApplicationMenu: jest.fn()
}

jest.mock("electron", () => ({
  app: {
    getName: () => "Cliply",
    getVersion: () => "0.4.1",
    getLocale: () => "en-US",
    isPackaged: false,
    quit: jest.fn()
  },
  BrowserWindow: mockBrowserWindow,
  ipcMain: mockIpcMain,
  Menu: mockMenu,
  dialog: { showErrorBox: jest.fn(), showMessageBox: jest.fn() },
  shell: { openExternal: jest.fn() }
}))

const { IPC_CHANNELS } = require("../src/main/utils/constants")
const {
  MACOS_TRAFFIC_LIGHT_POSITION,
  createWindow
} = require("../src/main/window")
const { createMenu } = require("../src/main/menu")
const IPCHandlers = require("../src/main/ipc-handlers")

const ORIGINAL_PLATFORM = process.platform

function setPlatform(value) {
  Object.defineProperty(process, "platform", {
    value,
    configurable: true
  })
}

function makeFakeWindow() {
  const win = new EventEmitter()
  win.show = jest.fn()
  win.isDestroyed = jest.fn(() => false)
  win.isFullScreen = jest.fn(() => false)
  const webContents = new EventEmitter()
  Object.assign(webContents, {
    id: 1,
    send: jest.fn(),
    openDevTools: jest.fn(),
    setWindowOpenHandler: jest.fn(),
    getLastWebPreferences: () => ({
      webSecurity: true,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      allowRunningInsecureContent: false
    }),
    session: {
      protocol: {
        handle: jest.fn(),
        unhandle: jest.fn()
      },
      webRequest: {
        onBeforeSendHeaders: jest.fn()
      }
    }
  })
  jest.spyOn(webContents, "on")
  win.webContents = webContents
  return win
}

function makeFakeApp() {
  return {
    mainWindow: null,
    isQuitting: false,
    getAppIcon: jest.fn(() => "/fake/icon.png"),
    giveYouTubeEmbedsAReferer: jest.fn(),
    onWindowClosed: jest.fn(),
    loadApplication: jest.fn(),
    ipcHandlers: { setMainWindow: jest.fn() }
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  setPlatform(ORIGINAL_PLATFORM)
})

afterAll(() => {
  setPlatform(ORIGINAL_PLATFORM)
})

describe("macOS hiddenInset window chrome", () => {
  test("uses hiddenInset and centered trafficLightPosition on darwin", () => {
    setPlatform("darwin")
    const fakeWin = makeFakeWindow()
    mockBrowserWindow.mockImplementation(() => fakeWin)

    createWindow(makeFakeApp())

    expect(mockBrowserWindow).toHaveBeenCalledTimes(1)
    const options = mockBrowserWindow.mock.calls[0][0]
    expect(options.titleBarStyle).toBe("hiddenInset")
    expect(options.trafficLightPosition).toEqual(MACOS_TRAFFIC_LIGHT_POSITION)
  })

  test.each(["win32", "linux"])(
    "uses default native title bar without trafficLightPosition on %s",
    (platform) => {
      setPlatform(platform)
      const fakeWin = makeFakeWindow()
      mockBrowserWindow.mockImplementation(() => fakeWin)

      createWindow(makeFakeApp())

      const options = mockBrowserWindow.mock.calls[0][0]
      expect(options.titleBarStyle).toBe("default")
      expect(options.trafficLightPosition).toBeUndefined()
    }
  )

  test("forwards enter-full-screen and leave-full-screen to the renderer", () => {
    setPlatform("darwin")
    const fakeWin = makeFakeWindow()
    mockBrowserWindow.mockImplementation(() => fakeWin)

    createWindow(makeFakeApp())

    fakeWin.emit("enter-full-screen")
    fakeWin.emit("leave-full-screen")

    expect(fakeWin.webContents.send).toHaveBeenNthCalledWith(
      1,
      IPC_CHANNELS.WINDOW_FULLSCREEN_CHANGED,
      true
    )
    expect(fakeWin.webContents.send).toHaveBeenNthCalledWith(
      2,
      IPC_CHANNELS.WINDOW_FULLSCREEN_CHANGED,
      false
    )
  })

  test("ignores fullscreen events once the window is destroyed", () => {
    setPlatform("darwin")
    const fakeWin = makeFakeWindow()
    fakeWin.isDestroyed.mockReturnValue(true)
    mockBrowserWindow.mockImplementation(() => fakeWin)

    createWindow(makeFakeApp())
    fakeWin.emit("enter-full-screen")

    expect(fakeWin.webContents.send).not.toHaveBeenCalled()
  })

  test("hands off YouTube embed 'Watch on YouTube' popups to system browser while denying Electron windows", () => {
    const { shell, app } = require("electron")
    const { getAppIcon } = require("../src/main/window")
    const fakeWin = makeFakeWindow()
    mockBrowserWindow.mockImplementation(() => fakeWin)
    createWindow(makeFakeApp())

    const handler = fakeWin.webContents.setWindowOpenHandler.mock.calls[0][0]
    expect(
      handler({
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        frame: { url: "https://www.youtube.com/embed/dQw4w9WgXcQ" }
      })
    ).toEqual({ action: "deny" })
    expect(shell.openExternal).toHaveBeenCalledWith("https://www.youtube.com/watch?v=dQw4w9WgXcQ")

    shell.openExternal.mockClear()
    expect(
      handler({
        url: "file:///etc/passwd",
        frame: { url: "https://www.youtube.com/embed/dQw4w9WgXcQ" }
      })
    ).toEqual({ action: "deny" })
    expect(shell.openExternal).not.toHaveBeenCalled()

    // Packaged getAppIcon resolves under process.resourcesPath/assets on all OSes
    const prevPackaged = app.isPackaged
    const prevResources = process.resourcesPath
    try {
      app.isPackaged = true
      process.resourcesPath = "/opt/cliply/resources"
      setPlatform("win32")
      expect(getAppIcon()).toContain("icon.ico")
      expect(getAppIcon()).toContain("resources")
    } finally {
      app.isPackaged = prevPackaged
      process.resourcesPath = prevResources
    }
  })
})

describe("window:is-fullscreen IPC handler", () => {
  test("reports mainWindow.isFullScreen() and cleans up on shutdown", async () => {
    const fakeWin = makeFakeWindow()
    const handlers = new IPCHandlers({
      ytdlpEngine: {},
      settingsStore: { getDownloadCount: async () => 0 },
      cookieManager: {}
    })
    handlers.setMainWindow(fakeWin)

    const isFullscreenCall = mockIpcMain.handle.mock.calls.find(
      ([channel]) => channel === IPC_CHANNELS.WINDOW_IS_FULLSCREEN
    )
    expect(isFullscreenCall).toBeDefined()

    const [, listener] = isFullscreenCall
    expect(await listener({})).toEqual({
      success: true,
      data: { isFullscreen: false }
    })

    fakeWin.isFullScreen.mockReturnValue(true)
    expect(await listener({})).toEqual({
      success: true,
      data: { isFullscreen: true }
    })

    fakeWin.isDestroyed.mockReturnValue(true)
    expect(await listener({})).toEqual({
      success: true,
      data: { isFullscreen: false }
    })

    handlers.cleanup()
    expect(mockIpcMain.removeHandler).toHaveBeenCalledWith(
      IPC_CHANNELS.WINDOW_IS_FULLSCREEN
    )
  })
})

describe("Toggle Fullscreen menu accelerator", () => {
  function findFullscreenItem(template) {
    for (const menu of template) {
      for (const item of menu.submenu || []) {
        if (item.role === "togglefullscreen") {
          return item
        }
      }
    }
    return null
  }

  test("uses Control+Command+F on macOS", () => {
    setPlatform("darwin")
    createMenu({
      mainWindow: makeFakeWindow(),
      services: {
        ytdlpEngine: { getKnownVersion: () => "2026.12.12" },
        analytics: { isEnabled: () => true },
        settingsStore: {}
      }
    })

    const template = mockMenu.buildFromTemplate.mock.calls[0][0]
    expect(findFullscreenItem(template)?.accelerator).toBe("Control+Command+F")
  })

  test("uses F11 on Windows and Linux", () => {
    setPlatform("win32")
    createMenu({
      mainWindow: makeFakeWindow(),
      services: {
        ytdlpEngine: { getKnownVersion: () => "2026.12.12" },
        analytics: { isEnabled: () => true },
        settingsStore: {}
      }
    })

    const template = mockMenu.buildFromTemplate.mock.calls[0][0]
    expect(findFullscreenItem(template)?.accelerator).toBe("F11")
  })
})
