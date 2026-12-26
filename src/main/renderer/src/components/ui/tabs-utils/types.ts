import type { CSSProperties, HTMLAttributes } from "react"
import type { Options } from "roughjs/bin/core"

export type FillStyle =
  | "hachure"
  | "solid"
  | "zigzag"
  | "cross-hatch"
  | "dots"
  | "dashed"
  | "zigzag-line"

export type RoughShape =
  | "rectangle"
  | "ellipse"
  | "line"
  | "line-vertical"
  | "path"

export interface SketchProps {
  roughness?: number
  seed?: number
  sketchColor?: string
  bowing?: number
  fillStyle?: FillStyle
  strokeWidth?: number
  hachureGap?: number
  hachureAngle?: number
  fillWeight?: number
}

export interface RoughSvgProps extends SketchProps {
  shape?: RoughShape
  width?: number
  height?: number
  fill?: string
  inset?: number
  path?: string
  className?: string
  style?: CSSProperties
}

export type PolymorphicClassName = Pick<
  HTMLAttributes<HTMLElement>,
  "className" | "style"
>

export const DEFAULT_ROUGHNESS = 1.5
export const DEFAULT_BOWING = 1
export const DEFAULT_STROKE_WIDTH = 1.75
export const DEFAULT_INK = "#334155"
export const DEFAULT_DARK_INK = "#cbd5e1"
export const DEFAULT_PAPER = "#f8fafc"
export const DEFAULT_DARK_PAPER = "#0f172a"
export const DEFAULT_DARK_CARD_BG = "#0f172a"
export const DEFAULT_INSET = 3

export const SKETCH_COLORS = {
  ink: DEFAULT_INK,
  accent: "#0e7490",
  accentFill: "#ecfeff",
  secondaryFill: "#e2e8f0",
  paper: "#f1f5f9",
  info: "#0284c7",
  warning: "#b45309",
  error: "#b91c1c",
  success: "#047857",
  accentInk: "#0e7490"
} as const

export const DARK_SKETCH_COLORS = {
  ink: DEFAULT_DARK_INK,
  accent: "#22d3ee",
  accentInk: "#22d3ee",
  accentFill: "rgba(34, 211, 238, 0.18)",
  secondaryFill: "rgba(255, 255, 255, 0.08)",
  paper: DEFAULT_DARK_PAPER,
  cardBg: DEFAULT_DARK_CARD_BG,
  shadow: "#000000",
  info: "#38bdf8",
  warning: "#fbbf24",
  error: "#f87171",
  success: "#34d399"
} as const

export function toRoughOptions(
  props: SketchProps & { fill?: string; stroke?: string }
): Options {
  const stroke = props.stroke ?? props.sketchColor ?? DEFAULT_INK
  const options: Options = {
    roughness: props.roughness ?? DEFAULT_ROUGHNESS,
    bowing: props.bowing ?? DEFAULT_BOWING,
    stroke,
    strokeWidth: props.strokeWidth ?? DEFAULT_STROKE_WIDTH,
    seed: props.seed
  }
  if (props.fill) {
    options.fill = props.fill
    options.fillStyle = props.fillStyle ?? "hachure"
    if (props.hachureGap !== undefined) options.hachureGap = props.hachureGap
    if (props.hachureAngle !== undefined)
      options.hachureAngle = props.hachureAngle
    if (props.fillWeight !== undefined) options.fillWeight = props.fillWeight
  }
  return options
}
