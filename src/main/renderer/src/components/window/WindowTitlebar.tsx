import { cn } from "@/lib/utils"
import { useEffect, useState } from "react"

/**
 * macOS hiddenInset window drag region and platform/fullscreen coordinator.
 *
 * On macOS, main creates the BrowserWindow with `titleBarStyle: "hiddenInset"`,
 * which hides the native title bar and insets the traffic-light buttons over
 * the web view. Without an explicit `-webkit-app-region: drag` strip, the
 * window cannot be dragged with the mouse at all.
 *
 * This component:
 * 1. Marks `<html data-platform="darwin">` and `<html data-fullscreen="...">`
 *    so CSS variables (`--titlebar-height`, `--chrome-top`, `--header-top`)
 *    reserve clean clearance below the traffic lights outside fullscreen and
 *    collapse to 0px on Windows, Linux, and macOS fullscreen.
 * 2. Renders a fixed 38px drag strip at the very top of the viewport (below
 *    `z-50` overlays/dialogs/`DownloadsPanel`), staying transparent at rest
 *    and adding a subtle frosted surface once the page scrolls so scrolled
 *    content never clashes visually with the traffic lights.
 */
export function WindowTitlebar() {
  const isMacOS = Boolean(
    typeof window !== "undefined" && window.electronAPI?.platform?.isMacOS
  )
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if (!isMacOS) return

    const root = document.documentElement
    root.dataset.platform = "darwin"
    root.dataset.fullscreen = "false"

    let active = true
    const windowApi = window.electronAPI?.window

    if (windowApi?.isFullscreen) {
      windowApi
        .isFullscreen()
        .then((response) => {
          if (!active) return
          const full = Boolean(response?.success && response.data?.isFullscreen)
          setIsFullscreen(full)
          root.dataset.fullscreen = full ? "true" : "false"
        })
        .catch(() => {
          // Leave default non-fullscreen state if IPC is unavailable.
        })
    }

    const unsubscribe = windowApi?.onFullscreenChange?.((full) => {
      if (!active) return
      const next = Boolean(full)
      setIsFullscreen(next)
      root.dataset.fullscreen = next ? "true" : "false"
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
