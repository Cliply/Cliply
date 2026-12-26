import { useEffect, useMemo, useState } from "react"
import { useDoodleUI } from "./use-sketch-defaults"
import {
  DARK_SKETCH_COLORS,
  DEFAULT_DARK_CARD_BG,
  DEFAULT_DARK_INK,
  DEFAULT_DARK_PAPER,
  DEFAULT_INK,
  DEFAULT_PAPER,
  SKETCH_COLORS
} from "./types"

export interface ResolvedSketchTheme {
  isDark: boolean
  ink: string
  paper: string
  cardBg: string
  shadow: string
  accent: string
  accentInk: string
  accentFill: string
  secondaryFill: string
  info: string
  warning: string
  error: string
  success: string
}

function checkIsDark(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false
  }
  const root = document.documentElement
  if (root.classList.contains("light")) return false
  const dataTheme = root.getAttribute("data-theme")
  if (dataTheme === "light") return false
  if (root.classList.contains("dark")) return true
  if (dataTheme === "dark") return true
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return true
  }
  return false
}

function cssColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
  return value || fallback
}

export function useSketchTheme(
  sketchColorOverride?: string
): ResolvedSketchTheme {
  const doodleContext = useDoodleUI()
  const contextTheme = doodleContext?.theme

  const [isClientDark, setIsClientDark] = useState<boolean>(() => {
    if (contextTheme === "dark") return true
    if (contextTheme === "light") return false
    return checkIsDark()
  })

  useEffect(() => {
    if (contextTheme === "dark") {
      setIsClientDark(true)
      return
    }
    if (contextTheme === "light") {
      setIsClientDark(false)
      return
    }

    const update = () => {
      setIsClientDark(checkIsDark())
    }
    update()

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null
    mediaQuery?.addEventListener?.("change", update)

    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((mutations) => {
            for (const m of mutations) {
              if (
                m.attributeName === "class" ||
                m.attributeName === "data-theme"
              ) {
                update()
                break
              }
            }
          })
        : null

    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"]
    })

    return () => {
      mediaQuery?.removeEventListener?.("change", update)
      observer?.disconnect()
    }
  }, [contextTheme])

  const isDark =
    contextTheme === "dark"
      ? true
      : contextTheme === "light"
        ? false
        : isClientDark

  return useMemo(() => {
    const js = isDark ? DARK_SKETCH_COLORS : SKETCH_COLORS
    const paperFallback = isDark ? DEFAULT_DARK_PAPER : DEFAULT_PAPER
    const cardFallback = isDark ? DEFAULT_DARK_CARD_BG : DEFAULT_PAPER
    const inkFallback = isDark ? DEFAULT_DARK_INK : DEFAULT_INK
    const stroke = cssColor("--doodle-ui-stroke-color", inkFallback)
    const ink = sketchColorOverride ?? stroke

    return {
      isDark,
      ink,
      paper: cssColor("--doodle-ui-bg-color", paperFallback),
      cardBg: cssColor("--doodle-ui-bg-color", cardFallback),
      shadow: isDark ? "rgba(0, 0, 0, 0.45)" : (sketchColorOverride ?? ink),
      accent: js.accent,
      accentInk: js.accentInk,
      accentFill: js.accentFill,
      secondaryFill: js.secondaryFill,
      info: js.info,
      warning: js.warning,
      error: js.error,
      success: js.success
    }
  }, [isDark, sketchColorOverride])
}
