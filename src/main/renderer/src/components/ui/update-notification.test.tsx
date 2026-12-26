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

  test("background auto-download stays quiet until downloaded, supports dismiss + menu reveal, and triggers restart", async () => {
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
        delivery: "auto"
      })
    })
    expect(screen.getByText(en["update.cardReady"])).toBeTruthy()
    expect(hasActionableUpdate(useUpdateStore.getState())).toBe(true)

    // Dismissing hides the pill while keeping the top-left menu badge active
    fireEvent.click(screen.getByRole("button", { name: en["update.later"] }))
    expect(hasActionableUpdate(useUpdateStore.getState())).toBe(true)

    // Clicking `update` in the top-left menu reveals the ready pill immediately
    act(() => {
      expect(updateActions.reveal()).toBe(true)
    })
    expect(screen.getByText(en["update.cardReady"])).toBeTruthy()

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: en["update.installRestart"] }))
    })
    expect(installUpdateMock).toHaveBeenCalledTimes(1)
    expect(trackMock).toHaveBeenCalledWith("app_update_action", {
      update_action: "install_now",
      update_delivery: "auto",
      to_version: "0.5.0"
    })
  })

  test("hydrates an already-downloaded update from main snapshot on mount", async () => {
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
      expect(screen.getByText(en["update.cardReady"])).toBeTruthy()
    })
    expect(screen.getByText("v0.5.0")).toBeTruthy()
  })
})
