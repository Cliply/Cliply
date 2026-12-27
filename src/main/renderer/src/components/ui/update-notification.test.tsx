// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import type { UpdateInfo, UpdateProgress, UpdateSnapshot } from "@/lib/api"
import { en } from "@/lib/i18n/en"
import { useLocale } from "@/lib/i18n"
import {
  hasActionableUpdate,
  updateActions,
  useUpdateStore
} from "@/lib/stores/updateStore"
import { UpdateNotification } from "./update-notification"

const listeners: {
  checking?: () => void
  notAvailable?: () => void
  available?: (info: UpdateInfo) => void
  progress?: (p: UpdateProgress) => void
  downloaded?: (info: UpdateInfo) => void
  error?: (e: { message: string }) => void
} = {}

const openExternalMock = vi.fn<(url: string) => Promise<boolean>>(() =>
  Promise.resolve(true)
)
const installUpdateMock = vi.fn<() => Promise<boolean>>(() =>
  Promise.resolve(true)
)
const downloadUpdateMock = vi.fn<() => Promise<boolean>>(() =>
  Promise.resolve(true)
)
const getStateMock = vi.fn<() => Promise<UpdateSnapshot | null>>(() =>
  Promise.resolve(null)
)
const trackMock = vi.fn()

vi.mock("@/lib/analytics", () => ({
  track: (...args: unknown[]) => trackMock(...args)
}))

vi.mock("@/lib/api", () => ({
  systemApi: {
    openExternal: (url: string) => openExternalMock(url)
  },
  updaterApi: {
    downloadUpdate: () => downloadUpdateMock(),
    installUpdate: () => installUpdateMock(),
    getState: () => getStateMock(),
    events: {
      onUpdateChecking: (cb: () => void) => {
        listeners.checking = cb
        return () => {}
      },
      onUpdateNotAvailable: (cb: () => void) => {
        listeners.notAvailable = cb
        return () => {}
      },
      onUpdateAvailable: (cb: (info: UpdateInfo) => void) => {
        listeners.available = cb
        return () => {}
      },
      onDownloadProgress: (cb: (p: UpdateProgress) => void) => {
        listeners.progress = cb
        return () => {}
      },
      onUpdateDownloaded: (cb: (info: UpdateInfo) => void) => {
        listeners.downloaded = cb
        return () => {}
      },
      onUpdateError: (cb: (e: { message: string }) => void) => {
        listeners.error = cb
        return () => {}
      }
    }
  }
}))

beforeEach(() => {
  vi.clearAllMocks()
  updateActions.reset()
  getStateMock.mockResolvedValue(null)
  installUpdateMock.mockResolvedValue(true)
  useLocale.setState({ locale: "en" })
})

afterEach(() => {
  cleanup()
})

describe("UpdateNotification", () => {
  test("macOS manual update renders 1-click direct dmg button and tracks app_update_action", () => {
    render(<UpdateNotification />)

    act(() => {
      listeners.available?.({
        version: "0.5.0",
        requiresManualDownload: true,
        platform: "darwin",
        delivery: "manual_mac",
        downloadUrl:
          "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-arm64.dmg",
        releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
      })
    })

    expect(screen.getByText(en["update.available"])).toBeTruthy()
    expect(screen.getByText("v0.5.0")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: en["update.downloadDmg"] }))
    expect(openExternalMock).toHaveBeenCalledWith(
      "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-arm64.dmg"
    )
    expect(trackMock).toHaveBeenCalledWith("app_update_action", {
      update_action: "manual_download",
      update_delivery: "manual_mac",
      to_version: "0.5.0"
    })
  })

  test("Linux .deb manual update offers direct deb download button", () => {
    render(<UpdateNotification />)

    act(() => {
      listeners.available?.({
        version: "0.5.0",
        requiresManualDownload: true,
        platform: "linux-deb",
        delivery: "manual_deb",
        downloadUrl:
          "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-amd64.deb",
        releasePageUrl: "https://github.com/Cliply/Cliply/releases/tag/v0.5.0"
      })
    })

    fireEvent.click(screen.getByRole("button", { name: en["update.downloadDeb"] }))
    expect(openExternalMock).toHaveBeenCalledWith(
      "https://github.com/Cliply/Cliply/releases/download/v0.5.0/Cliply-0.5.0-amd64.deb"
    )
  })

  test("background auto-update stays 100% silent (zero 'restart or later?' prompt) and installs immediately when `update` menu item is clicked", async () => {
    render(<UpdateNotification />)

    act(() => {
      listeners.available?.({
        version: "0.5.0",
        autoDownloading: true,
        delivery: "auto",
        manual: false
      })
      listeners.progress?.({ percent: 50, bytesPerSecond: 102400 })
    })
    expect(screen.queryByRole("status")).toBeNull()

    act(() => {
      listeners.downloaded?.({
        version: "0.5.0",
        autoInstallOnQuit: true,
        delivery: "auto",
        manual: false
      })
    })

    // Zero floating prompt on self-updating builds — installs silently on quit
    expect(screen.queryByRole("status")).toBeNull()
    expect(installUpdateMock).not.toHaveBeenCalled()
    // Subtle top-left `update •` indicator is armed
    expect(hasActionableUpdate(useUpdateStore.getState())).toBe(true)

    // Explicit click on `update •` triggers immediate silent install with zero choice modal
    await act(async () => {
      expect(updateActions.reveal()).toBe(true)
    })

    await waitFor(() => {
      expect(installUpdateMock).toHaveBeenCalledTimes(1)
    })
    expect(trackMock).toHaveBeenCalledWith("app_update_action", {
      update_action: "install_now",
      update_delivery: "auto",
      to_version: "0.5.0"
    })
  })

  test("manual update check shows live download progress and auto-applies on completion, deferring cleanly if a media task is active", async () => {
    installUpdateMock.mockResolvedValueOnce(false)
    render(<UpdateNotification />)

    act(() => {
      listeners.available?.({
        version: "0.5.0",
        autoDownloading: true,
        delivery: "auto",
        manual: true
      })
      listeners.progress?.({ percent: 68, bytesPerSecond: 512000 })
    })

    // Live progress shown without any "later" choice button
    expect(screen.getByText(en["update.cardDownloading"])).toBeTruthy()
    expect(screen.queryByRole("button", { name: en["update.later"] })).toBeNull()

    await act(async () => {
      listeners.downloaded?.({
        version: "0.5.0",
        autoInstallOnQuit: true,
        delivery: "auto",
        manual: true
      })
    })

    await waitFor(() => {
      expect(installUpdateMock).toHaveBeenCalledTimes(1)
    })
    // Because installUpdate returned false (active download/export), phase reverts cleanly to ready_to_install
    await waitFor(() => {
      expect(useUpdateStore.getState().phase).toBe("ready_to_install")
    })
  })

  test("hydrates an already-downloaded update silently from main snapshot without popping a dialog", async () => {
    getStateMock.mockResolvedValueOnce({
      phase: "ready_to_install",
      info: {
        version: "0.5.0",
        autoInstallOnQuit: true,
        delivery: "auto"
      },
      progress: null,
      error: null,
      manual: false
    })

    render(<UpdateNotification />)

    await waitFor(() => {
      expect(hasActionableUpdate(useUpdateStore.getState())).toBe(true)
    })
    expect(screen.queryByRole("status")).toBeNull()
  })
})
