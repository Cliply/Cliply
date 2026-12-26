import type { ForwardedRef, MutableRefObject } from "react"

export function assignRef<T>(
  ref: ForwardedRef<T> | undefined,
  value: T | null
) {
  if (!ref) return
  if (typeof ref === "function") ref(value)
  else (ref as MutableRefObject<T | null>).current = value
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

export const DEFAULT_SEED = 0

export const doodleUiFontFamily =
  'var(--doodle-ui-font, var(--doodle-ui-font-family, "Space Grotesk", inherit))'

export function doodleUiFontWeight(fallback: number): string {
  return `var(--doodle-ui-font-weight, ${fallback})`
}

export function cn(
  ...parts: Array<string | undefined | false | null>
): string | undefined {
  const value = parts.filter(Boolean).join(" ")
  return value.length > 0 ? value : undefined
}

export function deriveSeed(base: number, key: string): number {
  let hash = 0
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0
  }
  return (base + (hash >>> 0)) % 2 ** 31
}
