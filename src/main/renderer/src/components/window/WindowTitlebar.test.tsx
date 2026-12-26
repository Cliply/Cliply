// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WindowTitlebar } from "./WindowTitlebar"

describe("WindowTitlebar", () => {
  const originalElectronAPI = window.electronAPI

  beforeEach(() => {
    delete document.documentElement.dataset.platform
    delete document.documentElement.dataset.fullscreen
    Object.defineProperty(window, "scrollY", {
      value: 0,
      writable: true,
      configurable: true
    })
  })

  afterEach(() => {
    cleanup()
    if (originalElectronAPI === undefined) {
      delete (window as Partial<Window>).electronAPI
    } else {
      window.electronAPI = originalElectronAPI
    }
    delete document.documentElement.dataset.platform
    delete document.documentElement.dataset.fullscreen
  })

  it("renders nothing and leaves document attributes untouched on non-macOS", () => {
    ;(window as unknown as Record<string, unknown>).electronAPI = {
      platform: {
        isWindows: true,
        isMacOS: false,
        isLinux: false,
        platform: "win32",
        arch: "x64",
        versions: {}
      }
    }

    const { container } = render(<WindowTitlebar />)

    expect(container.querySelector("[data-window-titlebar]")).toBeNull()
    expect(document.documentElement.dataset.platform).toBeUndefined()
    expect(document.documentElement.dataset.fullscreen).toBeUndefined()
  })

  it("renders a draggable 38px titlebar strip and sets darwin attributes on macOS", async () => {
    const isFullscreen = vi.fn().mockResolvedValue({
      success: true,
      data: { isFullscreen: false }
    })
    const unsubscribe = vi.fn()
    const onFullscreenChange = vi.fn(() => unsubscribe)

    ;(window as unknown as Record<string, unknown>).electronAPI = {
      platform: {
        isWindows: false,
        isMacOS: true,
        isLinux: false,
        platform: "darwin",
        arch: "arm64",
        versions: {}
      },
      window: { isFullscreen, onFullscreenChange }
    }

    const { container, unmount } = render(<WindowTitlebar />)

    await act(async () => {
      await Promise.resolve()
    })

    const bar = container.querySelector("[data-window-titlebar]")
    expect(bar).not.toBeNull()
    expect(bar?.className).toContain("app-drag")
    expect(bar?.className).toContain("h-[var(--titlebar-height)]")
    expect(document.documentElement.dataset.platform).toBe("darwin")
    expect(document.documentElement.dataset.fullscreen).toBe("false")

    unmount()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.platform).toBeUndefined()
    expect(document.documentElement.dataset.fullscreen).toBeUndefined()
  })

  it("collapses the drag strip and updates data-fullscreen on fullscreen transitions", async () => {
    let listener: ((isFullscreen: boolean) => void) | null = null
    const isFullscreen = vi.fn().mockResolvedValue({
      success: true,
      data: { isFullscreen: false }
    })
    const onFullscreenChange = vi.fn((cb: (full: boolean) => void) => {
      listener = cb
      return vi.fn()
    })

    ;(window as unknown as Record<string, unknown>).electronAPI = {
      platform: {
        isWindows: false,
        isMacOS: true,
        isLinux: false,
        platform: "darwin",
        arch: "arm64",
        versions: {}
      },
      window: { isFullscreen, onFullscreenChange }
    }

    const { container } = render(<WindowTitlebar />)

    await act(async () => {
      await Promise.resolve()
    })
    expect(container.querySelector("[data-window-titlebar]")).not.toBeNull()

    act(() => {
      listener?.(true)
    })
    expect(container.querySelector("[data-window-titlebar]")).toBeNull()
    expect(document.documentElement.dataset.fullscreen).toBe("true")

    act(() => {
      listener?.(false)
    })
    expect(container.querySelector("[data-window-titlebar]")).not.toBeNull()
    expect(document.documentElement.dataset.fullscreen).toBe("false")
  })

  it("never lets a delayed initial isFullscreen() response clobber an earlier push event", async () => {
    let listener: ((isFullscreen: boolean) => void) | null = null
    let resolveInitial: ((value: unknown) => void) | null = null
    const isFullscreen = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveInitial = resolve
        })
    )
    const onFullscreenChange = vi.fn((cb: (full: boolean) => void) => {
      listener = cb
      return vi.fn()
    })

    ;(window as unknown as Record<string, unknown>).electronAPI = {
      platform: {
        isWindows: false,
        isMacOS: true,
        isLinux: false,
        platform: "darwin",
        arch: "arm64",
        versions: {}
      },
      window: { isFullscreen, onFullscreenChange }
    }

    const { container } = render(<WindowTitlebar />)

    act(() => {
      listener?.(true)
    })
    expect(container.querySelector("[data-window-titlebar]")).toBeNull()
    expect(document.documentElement.dataset.fullscreen).toBe("true")

    await act(async () => {
      resolveInitial?.({ success: true, data: { isFullscreen: false } })
      await Promise.resolve()
    })

    expect(container.querySelector("[data-window-titlebar]")).toBeNull()
    expect(document.documentElement.dataset.fullscreen).toBe("true")
  })

  it("adds a frosted surface when scrolled so content does not clash with traffic lights", async () => {
    ;(window as unknown as Record<string, unknown>).electronAPI = {
      platform: {
        isWindows: false,
        isMacOS: true,
        isLinux: false,
        platform: "darwin",
        arch: "arm64",
        versions: {}
      }
    }

    const { container } = render(<WindowTitlebar />)

    const bar = container.querySelector("[data-window-titlebar]")
    expect(bar?.className).not.toContain("backdrop-blur-md")

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 40, configurable: true })
      window.dispatchEvent(new Event("scroll"))
    })
    expect(
      container.querySelector("[data-window-titlebar]")?.className
    ).toContain("backdrop-blur-md")

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true })
      window.dispatchEvent(new Event("scroll"))
    })
    expect(
      container.querySelector("[data-window-titlebar]")?.className
    ).not.toContain("backdrop-blur-md")
  })
})
