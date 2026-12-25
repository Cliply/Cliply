import { cn } from "@/lib/utils"
import { useEffect, useLayoutEffect, useState } from "react"

/**
 * macOS hiddenInset window drag region and platform/fullscreen coordinator.
 *
 * On macOS, main creates the BrowserWindow with `titleBarStyle: "hiddenInset"`,
 * which hides the native title bar and insets the traffic-light buttons over
 * the web view. Without an explicit `-webkit-app-region: drag` strip, the
 * window cannot be dragged with the mouse at all.
 *
 * Applies `data-platform="darwin"` and `data-fullscreen` synchronously in
 * `useLayoutEffect` so the first frame paints with safe traffic-light clearance.
 */
export function WindowTitlebar() {
  const isMacOS = Boolean(
    typeof window !== "undefined" && window.electronAPI?.platform?.isMacOS
  )
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useLayoutEffect(() => {
    if (!isMacOS) return

    const root = document.documentElement
    root.dataset.platform = "darwin"
    root.dataset.fullscreen = "false"

    let active = true
    let hasEvent = false
    const windowApi = window.electronAPI?.window

    const applyFullscreen = (full: boolean) => {
      const next = Boolean(full)
      setIsFullscreen(next)
      root.dataset.fullscreen = next ? "true" : "false"
    }

    // Subscribe before invoking `isFullscreen()` so an early push transition
    // cannot be missed or clobbered by a slower initial promise response.
    const unsubscribe = windowApi?.onFullscreenChange?.((full) => {
      if (!active) return
      hasEvent = true
      applyFullscreen(full)
    })

    windowApi
      ?.isFullscreen?.()
      .then((response) => {
        if (!active || hasEvent) return
        applyFullscreen(Boolean(response?.success && response.data?.isFullscreen))
      })
      .catch(() => {
        // Leave default non-fullscreen state if IPC is unavailable.
      })

    return () => {
      active = false
      unsubscribe?.()
      delete root.dataset.platform
      delete root.dataset.fullscreen
    }
  }, [isMacOS])

  useEffect(() => {
    if (!isMacOS || isFullscreen) {
      setScrolled(false)
      return
    }

    const updateScroll = () => {
      setScrolled(window.scrollY > 4)
    }

    updateScroll()
    window.addEventListener("scroll", updateScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", updateScroll)
    }
  }, [isMacOS, isFullscreen])

  if (!isMacOS || isFullscreen) {
    return null
  }

  return (
    <div
      data-window-titlebar=""
      aria-hidden="true"
      className={cn(
        "fixed inset-x-0 top-0 z-40 h-[var(--titlebar-height)] app-drag transition-colors duration-200",
        scrolled &&
          "border-b border-border/40 bg-background/80 backdrop-blur-md"
      )}
    />
  )
}
