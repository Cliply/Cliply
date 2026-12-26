import { useSyncExternalStore, type RefObject } from "react"
import { useIsomorphicLayoutEffect } from "./use-isomorphic-layout-effect"
import { useDoodleUI } from "./use-sketch-defaults"

export const DRAW_IN_DURATION_MS = 400
export const DRAW_IN_MARK_MS = 240

const DRAW_IN_EASING = "ease-out"

const running = new WeakMap<Element, Animation[]>()

function subscribeReducedMotion(onStoreChange: () => void) {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {}
  }
  const media = window.matchMedia("(prefers-reduced-motion: reduce)")
  media.addEventListener?.("change", onStoreChange)
  return () => media.removeEventListener?.("change", onStoreChange)
}

function getReducedMotionSnapshot() {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  )
}

export function useAnimate(animate?: boolean): boolean {
  const { animate: providerAnimate, forceAnimate } = useDoodleUI()
  const prefersReducedMotion = usePrefersReducedMotion()
  if (prefersReducedMotion && !forceAnimate) return false
  if (animate !== undefined) return animate
  return providerAnimate
}

function collectStrokePaths(root: Element): SVGPathElement[] {
  const groups = root.querySelectorAll("g")
  if (groups.length > 0) {
    const paths: SVGPathElement[] = []
    groups.forEach((group) => {
      const children = group.querySelectorAll(":scope > path")
      if (children.length === 0) return
      paths.push(children[children.length - 1] as SVGPathElement)
    })
    return paths
  }
  return Array.from(root.querySelectorAll("path"))
}

export function getStrokePaths(target: Element): SVGPathElement[] {
  const tag = target.tagName.toLowerCase()
  if (tag === "path") return [target as SVGPathElement]
  if (tag === "svg") return collectStrokePaths(target)

  const svgs = target.querySelectorAll("svg")
  if (svgs.length > 0) {
    return Array.from(svgs).flatMap((svg) => collectStrokePaths(svg))
  }
  return collectStrokePaths(target)
}

function clearDash(path: SVGPathElement) {
  path.style.strokeDasharray = ""
  path.style.strokeDashoffset = ""
  path.style.willChange = ""
}

export function cancelDrawIn(target: Element | null): void {
  if (!target) return
  const animations = running.get(target)
  animations?.forEach((animation) => animation.cancel())
  running.delete(target)
  getStrokePaths(target).forEach(clearDash)
}

export function drawIn(
  target: Element,
  duration: number = DRAW_IN_DURATION_MS,
  delay: number = 0
): void {
  cancelDrawIn(target)
  const paths = getStrokePaths(target)
  const animations: Animation[] = []

  for (const path of paths) {
    let length = 0
    try {
      length = path.getTotalLength()
    } catch {
      continue
    }
    if (length <= 0) continue

    path.style.willChange = "stroke-dashoffset"
    path.style.strokeDasharray = `${length}`
    try {
      if (typeof path.animate !== "function") {
        clearDash(path)
        continue
      }
      const animation = path.animate(
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        {
          duration,
          delay,
          easing: DRAW_IN_EASING,
          fill: "forwards"
        }
      )
      animation.finished
        .then(() => {
          clearDash(path)
          try {
            animation.cancel()
          } catch {
            /* already finished */
          }
        })
        .catch(() => {
          clearDash(path)
        })
      animations.push(animation)
    } catch {
      clearDash(path)
    }
  }

  running.set(target, animations)
}

export function useDrawIn(
  pathRef: RefObject<Element | null>,
  duration: number = DRAW_IN_DURATION_MS,
  enabled: boolean = true,
  replayKey?: unknown,
  delay: number = 0
): void {
  useIsomorphicLayoutEffect(() => {
    const target = pathRef.current
    if (!target) return

    if (!enabled) {
      cancelDrawIn(target)
      return
    }

    let cancelled = false
    let lastPathSignature = ""
    let drewOnce = false

    const pathSignature = () =>
      getStrokePaths(target)
        .map((path) => path.getAttribute("d") ?? "")
        .join("|")

    const apply = () => {
      if (cancelled) return
      const paths = getStrokePaths(target)
      if (paths.length === 0) return
      const signature = pathSignature()
      if (signature === lastPathSignature && signature !== "") return
      lastPathSignature = signature
      drawIn(target, duration, delay)
      drewOnce = true
    }

    apply()

    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            apply()
          })
        : null
    observer?.observe(target, { childList: true, subtree: true })

    const settleMs = Math.max(duration + delay + 120, 520)
    const settleTimer = window.setTimeout(() => {
      observer?.disconnect()
      if (!drewOnce && !cancelled) apply()
    }, settleMs)

    return () => {
      cancelled = true
      window.clearTimeout(settleTimer)
      observer?.disconnect()
      cancelDrawIn(target)
    }
  }, [pathRef, duration, enabled, replayKey, delay])
}
