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
  /** Maximum scale factor applied to the hovered icon (GPU transform only). */
  magnification?: number
  /** Pointer influence radius in pixels. */
  distance?: number
}

export function DockNav({
  children,
  className,
  magnification = 1.15,
  distance = 110,
  onPointerMove,
  onPointerLeave,
  ...props
}: DockNavProps) {
  const reducedMotion = Boolean(useReducedMotion())
  const mouseX = useMotionValue(Infinity)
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
      magnification,
      distance,
      reducedMotion,
      isWarm,
      warmTooltips,
      coolTooltips
    }),
    [mouseX, magnification, distance, reducedMotion, isWarm, warmTooltips, coolTooltips]
  )

  return (
    <DockNavContext.Provider value={contextValue}>
      <nav
        onPointerMove={(event) => {
          if (!reducedMotion && event.pointerType === "mouse") {
            mouseX.set(event.clientX)
          }
          onPointerMove?.(event)
        }}
        onPointerLeave={(event) => {
          mouseX.set(Infinity)
          coolTooltips()
          onPointerLeave?.(event)
        }}
        className={cn(
          "inline-flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/90 px-2 py-1.5 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/90 app-no-drag",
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
  "data-downloads-toggle"?: string
  className?: string
}

export function DockNavItem({
  icon,
  label,
  to,
  href,
  active = false,
  badge,
  statusDot = false,
  disabled = false,
  onClick,
  "aria-expanded": ariaExpanded,
  "data-downloads-toggle": dataDownloadsToggle,
  className
}: DockNavItemProps) {
  const {
    mouseX,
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

  const distanceFromPointer = useTransform(mouseX, (val) => {
    if (reducedMotion || !Number.isFinite(val)) return Infinity
    const rect = itemRef.current?.getBoundingClientRect()
    if (!rect) return Infinity
    return val - (rect.left + rect.width / 2)
  })

  const targetScale = useTransform(
    distanceFromPointer,
    [-distance, 0, distance],
    [1, magnification, 1]
  )
  const targetY = useTransform(distanceFromPointer, [-distance, 0, distance], [0, -2.5, 0])

  const scale = useSpring(targetScale, { mass: 0.12, stiffness: 220, damping: 18 })
  const y = useSpring(targetY, { mass: 0.12, stiffness: 220, damping: 18 })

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
    }, 200)
  }

  const hideTooltip = () => {
    clearOpenTimer()
    setTooltipVisible(false)
  }

  const sharedClasses = cn(
    "relative flex size-9 touch-manipulation select-none items-center justify-center rounded-xl outline-none",
    "transition-[transform,background-color,color] duration-150 ease-snappy active:scale-[0.96] motion-reduce:transition-none",
    "focus-visible:ring-2 focus-visible:ring-cyan-500",
    active
      ? "bg-cyan-500/14 text-cyan-700 dark:bg-cyan-400/16 dark:text-cyan-300"
      : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/90 dark:hover:text-white",
    disabled && "pointer-events-none opacity-45",
    className
  )

  const innerContent = (
    <>
      <span className="flex items-center justify-center" aria-hidden="true">
        {icon}
      </span>

      {typeof badge === "number" && badge > 0 && (
        <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[10px] font-medium leading-none tabular-nums text-white">
          {badge}
        </span>
      )}

      {!badge && statusDot && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1 top-1 size-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"
        />
      )}

      {active && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1/2 h-1 w-3 -translate-x-1/2 rounded-full bg-cyan-600 dark:bg-cyan-400"
        />
      )}
    </>
  )

  const dataProps =
    dataDownloadsToggle !== undefined
      ? { "data-downloads-toggle": dataDownloadsToggle }
      : {}

  return (
    <motion.div
      ref={itemRef}
      style={reducedMotion ? undefined : { scale, y }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") showTooltip(false)
      }}
      onPointerLeave={hideTooltip}
      onFocus={() => showTooltip(true)}
      onBlur={hideTooltip}
      onKeyDown={(event) => {
        if (event.key === "Escape") hideTooltip()
      }}
      className="relative flex items-center justify-center"
    >
      {/* Origin-aware tooltip with instant subsequent hover behavior */}
      <span
        id={tooltipId}
        role="tooltip"
        aria-hidden={!tooltipVisible}
        data-instant={instantOpen ? "" : undefined}
        className={cn(
          "pointer-events-none absolute -top-9 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-medium text-white origin-bottom dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
          instantOpen || reducedMotion
            ? "transition-none"
            : "transition-[opacity,transform] duration-150 ease-snappy",
          tooltipVisible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-1 scale-95 opacity-0"
        )}
      >
        {label}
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
          {...dataProps}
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
          {...dataProps}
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
          {...dataProps}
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
        "mx-0.5 h-5 w-px shrink-0 bg-slate-200/90 dark:bg-slate-700/80",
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
