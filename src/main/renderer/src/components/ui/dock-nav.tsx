"use client"

import * as React from "react"
import {
  motion,
  type MotionValue,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform
} from "framer-motion"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"

interface DockNavContextValue {
  mouseX: MotionValue<number>
  mouseY: MotionValue<number>
  magnification: number
  distance: number
  reducedMotion: boolean
  isWarm: boolean
  warmTooltips: () => void
  coolTooltips: () => void
}

const DockNavContext = React.createContext<DockNavContextValue | null>(null)

function useDockNavContext() {
  const ctx = React.useContext(DockNavContext)
  if (!ctx) {
    throw new Error("DockNavItem must be used within a DockNav")
  }
  return ctx
}

export interface DockNavProps extends React.HTMLAttributes<HTMLElement> {
  /** Maximum scale factor applied to the hovered item from bottom origin (MacBook Dock zoom). */
  magnification?: number
  /** Pointer influence radius in pixels across sibling items. */
  distance?: number
}

export function DockNav({
  children,
  className,
  magnification = 1.16,
  distance = 165,
  onPointerMove,
  onPointerLeave,
  ...props
}: DockNavProps) {
  const reducedMotion = Boolean(useReducedMotion())
  const mouseX = useMotionValue(Infinity)
  const mouseY = useMotionValue(Infinity)
  const [isWarm, setIsWarm] = React.useState(false)
  const coolTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const warmTooltips = React.useCallback(() => {
    if (coolTimerRef.current) {
      clearTimeout(coolTimerRef.current)
      coolTimerRef.current = null
    }
    setIsWarm(true)
  }, [])

  const coolTooltips = React.useCallback(() => {
    if (coolTimerRef.current) clearTimeout(coolTimerRef.current)
    coolTimerRef.current = setTimeout(() => {
      setIsWarm(false)
      coolTimerRef.current = null
    }, 350)
  }, [])

  React.useEffect(() => {
    return () => {
      if (coolTimerRef.current) clearTimeout(coolTimerRef.current)
    }
  }, [])

  const contextValue = React.useMemo<DockNavContextValue>(
    () => ({
      mouseX,
      mouseY,
      magnification,
      distance,
      reducedMotion,
      isWarm,
      warmTooltips,
      coolTooltips
    }),
    [mouseX, mouseY, magnification, distance, reducedMotion, isWarm, warmTooltips, coolTooltips]
  )

  return (
    <DockNavContext.Provider value={contextValue}>
      <nav
        onPointerMove={(event) => {
          if (!reducedMotion && event.pointerType === "mouse") {
            mouseX.set(event.clientX)
            mouseY.set(event.clientY)
          }
          onPointerMove?.(event)
        }}
        onPointerLeave={(event) => {
          mouseX.set(Infinity)
          mouseY.set(Infinity)
          coolTooltips()
          onPointerLeave?.(event)
        }}
        className={cn(
          "inline-flex items-end gap-1.5 rounded-[22px] border border-slate-200/90 bg-slate-100/85 p-1.5 backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/90 app-no-drag",
          className
        )}
        {...props}
      >
        {children}
      </nav>
    </DockNavContext.Provider>
  )
}

export interface DockNavItemProps {
  icon: React.ReactNode
  label: string
  /** Optional hover caption shown in the floating MacBook-dock pill above the item. */
  hint?: string
  /** Whether to display `label` visibly beside the icon inside the dock tile. */
  showLabel?: boolean
  /** Internal router destination. Renders a `<Link>` when provided. */
  to?: string
  /** External URL destination. Renders an `<a>` when provided. */
  href?: string
  active?: boolean
  /** Live counter badge (hidden when 0 or undefined). */
  badge?: number
  /** Subtle live-session dot (e.g. open media file or active export). */
  statusDot?: boolean
  disabled?: boolean
  onClick?: (event: React.MouseEvent<HTMLElement>) => void
  "aria-expanded"?: boolean
  className?: string
}

export function DockNavItem({
  icon,
  label,
  hint,
  showLabel = false,
  to,
  href,
  active = false,
  badge,
  statusDot = false,
  disabled = false,
  onClick,
  "aria-expanded": ariaExpanded,
  className
}: DockNavItemProps) {
  const {
    mouseX,
    mouseY,
    magnification,
    distance,
    reducedMotion,
    isWarm,
    warmTooltips
  } = useDockNavContext()

  const itemRef = React.useRef<HTMLDivElement>(null)
  const [tooltipVisible, setTooltipVisible] = React.useState(false)
  const [instantOpen, setInstantOpen] = React.useState(false)
  const openTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const tooltipId = React.useId()

  const clearOpenTimer = React.useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  React.useEffect(() => clearOpenTimer, [clearOpenTimer])

  // Continuous 2D proximity curve so approaching from above or sweeping horizontally
  // blooms each item smoothly from its bottom anchor like the macOS Dock.
  const proximity = useTransform([mouseX, mouseY], ([xVal, yVal]) => {
    const x = Number(xVal)
    const y = Number(yVal)
    if (reducedMotion || !Number.isFinite(x) || !Number.isFinite(y)) return 0
    const rect = itemRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const dx = x - (rect.left + rect.width / 2)
    const dy = (y - (rect.top + rect.height / 2)) * 0.65
    const dist = Math.hypot(dx, dy)
    if (dist >= distance) return 0
    // Smooth cosine bell curve (0 -> 1 -> 0) for organic MacBook Dock magnification
    const t = dist / distance
    return 0.5 * (1 + Math.cos(Math.PI * t))
  })

  const targetScale = useTransform(proximity, [0, 1], [1, magnification])
  const targetY = useTransform(proximity, [0, 1], [0, -5.5])

  const scale = useSpring(targetScale, { mass: 0.14, stiffness: 250, damping: 19 })
  const y = useSpring(targetY, { mass: 0.14, stiffness: 250, damping: 19 })

  const showTooltip = (viaKeyboard = false) => {
    clearOpenTimer()
    if (isWarm || viaKeyboard) {
      setInstantOpen(true)
      setTooltipVisible(true)
      warmTooltips()
      return
    }
    setInstantOpen(false)
    openTimerRef.current = setTimeout(() => {
      setTooltipVisible(true)
      warmTooltips()
      openTimerRef.current = null
    }, 160)
  }

  const hideTooltip = () => {
    clearOpenTimer()
    setTooltipVisible(false)
  }

  const tooltipText = hint || label

  const sharedClasses = cn(
    "group/dock-item relative flex touch-manipulation select-none items-center border outline-none",
    showLabel
      ? "h-11 gap-2.5 rounded-2xl px-3.5"
      : "size-10 justify-center rounded-2xl",
    "transition-[transform,background-color,color,border-color] duration-150 ease-snappy active:scale-[0.96] motion-reduce:transition-none",
    "focus-visible:ring-2 focus-visible:ring-cyan-500",
    active
      ? "border-slate-200/90 bg-white text-slate-950 dark:border-slate-700/85 dark:bg-slate-800 dark:text-white"
      : "border-transparent text-slate-600 hover:border-slate-200/85 hover:bg-white/95 hover:text-slate-950 dark:text-slate-300 dark:hover:border-slate-700/80 dark:hover:bg-slate-800/95 dark:hover:text-white",
    disabled && "pointer-events-none opacity-45",
    className
  )

  const innerContent = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "relative flex size-8 shrink-0 items-center justify-center rounded-[10px] transition-[background-color,color,transform] duration-150 ease-snappy",
          active
            ? "bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950"
            : "bg-slate-200/75 text-slate-700 group-hover/dock-item:bg-cyan-500/14 group-hover/dock-item:text-cyan-700 dark:bg-slate-800/90 dark:text-slate-200 dark:group-hover/dock-item:bg-cyan-400/16 dark:group-hover/dock-item:text-cyan-300"
        )}
      >
        {icon}

        {!badge && statusDot && (
          <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex size-2.5 items-center justify-center rounded-full bg-white dark:bg-slate-900">
            <span className="size-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400" />
          </span>
        )}
      </span>

      {showLabel && (
        <span className="pr-0.5 font-mono text-[13px] font-medium tracking-tight">
          {label}
        </span>
      )}

      {typeof badge === "number" && badge > 0 && (
        <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[10px] font-medium leading-none tabular-nums text-white">
          {badge}
        </span>
      )}

      {active && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1/2 h-1 w-4 -translate-x-1/2 rounded-full bg-cyan-600 dark:bg-cyan-400"
        />
      )}
    </>
  )

  return (
    <motion.div
      ref={itemRef}
      style={
        reducedMotion
          ? undefined
          : { scale, y, transformOrigin: "50% 100%" }
      }
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") showTooltip(false)
      }}
      onPointerLeave={hideTooltip}
      onFocus={() => showTooltip(true)}
      onBlur={hideTooltip}
      onKeyDown={(event) => {
        if (event.key === "Escape") hideTooltip()
      }}
      className="relative flex origin-bottom items-center justify-center will-change-transform"
    >
      {/* Origin-aware MacBook-dock floating caption with instant subsequent hover */}
      <span
        id={tooltipId}
        role="tooltip"
        aria-hidden={!tooltipVisible}
        data-instant={instantOpen ? "" : undefined}
        className={cn(
          "pointer-events-none absolute -top-10 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-xl border border-slate-200/90 bg-slate-900/95 px-2.5 py-1 font-mono text-[11px] font-medium text-white origin-bottom dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-100",
          instantOpen || reducedMotion
            ? "transition-none"
            : "transition-[opacity,transform] duration-150 ease-snappy",
          tooltipVisible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-1 scale-95 opacity-0"
        )}
      >
        {tooltipText}
      </span>

      {to ? (
        <Link
          to={to}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          onClick={(event) => {
            hideTooltip()
            onClick?.(event)
          }}
          className={sharedClasses}
        >
          {innerContent}
        </Link>
      ) : href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          onClick={(event) => {
            hideTooltip()
            onClick?.(event)
          }}
          className={sharedClasses}
        >
          {innerContent}
        </a>
      ) : (
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          aria-expanded={ariaExpanded}
          onClick={(event) => {
            hideTooltip()
            onClick?.(event)
          }}
          className={sharedClasses}
        >
          {innerContent}
        </button>
      )}
    </motion.div>
  )
}

export function DockNavSeparator({ className }: { className?: string }) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      className={cn(
        "mx-0.5 my-auto h-5 w-px shrink-0 bg-slate-200/90 dark:bg-slate-700/80",
        className
      )}
    />
  )
}

export function DockNavSlot({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}) {
  return <div className={cn("relative flex items-center", className)}>{children}</div>
}
