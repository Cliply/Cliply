"use client"

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef
} from "react"
import { ChevronUp, Loader } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export type PopoverFormProps = {
  open: boolean
  setOpen: (open: boolean) => void
  openChild?: ReactNode
  successChild?: ReactNode
  showSuccess: boolean
  width?: string
  height?: string
  showCloseButton?: boolean
  title: string
  uid?: string
  side?: "top" | "bottom"
  align?: "start" | "center" | "end"
  triggerIcon?: ReactNode
  triggerLabel?: string
  unstyledTrigger?: boolean
  hideTrigger?: boolean
  closeLabel?: string
  className?: string
  triggerClassName?: string
}

const ORIGIN_MAP: Record<"top" | "bottom", Record<"start" | "center" | "end", string>> = {
  top: {
    start: "origin-bottom-left",
    center: "origin-bottom",
    end: "origin-bottom-right"
  },
  bottom: {
    start: "origin-top-left",
    center: "origin-top",
    end: "origin-top-right"
  }
}

const POSITION_MAP: Record<"top" | "bottom", string> = {
  top: "bottom-full mb-2.5",
  bottom: "top-full mt-2.5"
}

const ALIGN_MAP: Record<"start" | "center" | "end", string> = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0"
}

export function PopoverForm({
  open,
  setOpen,
  openChild,
  showSuccess,
  successChild,
  width = "364px",
  height = "192px",
  title = "Feedback",
  showCloseButton = false,
  uid,
  side = "top",
  align = "center",
  triggerIcon,
  triggerLabel,
  unstyledTrigger = false,
  hideTrigger = false,
  closeLabel = "Close",
  className,
  triggerClassName
}: PopoverFormProps) {
  const reduce = Boolean(useReducedMotion())
  const generatedId = useId()
  const baseId = uid || `${generatedId}-${title}`
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => {
    if (open) setOpen(false)
  })

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, setOpen])

  const useSharedLayout = false
  const transition = reduce
    ? { duration: 0.01 }
    : { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const }

  return (
    <div
      key={baseId}
      className={cn("relative inline-flex items-center justify-center", className)}
    >
      {!hideTrigger && (
        <motion.button
          type="button"
          layoutId={useSharedLayout ? `${baseId}-wrapper` : undefined}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(!open)}
          style={unstyledTrigger ? undefined : { borderRadius: 12 }}
          className={
            unstyledTrigger
              ? cn(
                  "inline-flex touch-manipulation items-center gap-1 rounded-sm outline-none transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500",
                  triggerClassName
                )
              : cn(
                  "flex h-9 touch-manipulation select-none items-center gap-1.5 border border-slate-200/90 bg-white/95 px-3 font-mono text-xs font-medium text-slate-700 outline-none",
                  "transition-[transform,background-color,border-color,color] duration-150 ease-snappy hover:border-cyan-500/45 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.97] motion-reduce:transition-none",
                  "focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-slate-800 dark:hover:text-white",
                  open &&
                    "border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/45 dark:bg-cyan-400/15 dark:text-cyan-300",
                  triggerClassName
                )
          }
        >
          {triggerIcon && (
            <span className="flex shrink-0 items-center" aria-hidden="true">
              {triggerIcon}
            </span>
          )}
          <motion.span layoutId={useSharedLayout ? `${baseId}-title` : undefined}>
            {triggerLabel ?? title}
          </motion.span>
        </motion.button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={title}
            layoutId={useSharedLayout ? `${baseId}-wrapper` : undefined}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: side === "top" ? 6 : -6 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: side === "top" ? 4 : -4 }}
            transition={transition}
            className={cn(
              "absolute z-50 overflow-hidden border border-slate-200/95 bg-slate-100/95 p-1 backdrop-blur-md outline-none dark:border-slate-700/90 dark:bg-slate-800/95",
              POSITION_MAP[side],
              ALIGN_MAP[align],
              ORIGIN_MAP[side][align]
            )}
            ref={ref}
            style={{
              borderRadius: 14,
              width,
              maxWidth: "calc(100vw - 1.5rem)",
              height
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-3.5 z-30 font-mono text-xs font-medium text-slate-500 data-[success=true]:text-transparent dark:text-slate-400"
              data-success={showSuccess}
            >
              {title}
            </span>

            {showCloseButton && (
              <div className="absolute -top-[5px] left-1/2 z-30 flex h-[26px] w-[24px] -translate-x-1/2 items-center justify-center">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="absolute z-10 -mt-0.5 flex size-5 touch-manipulation items-center justify-center rounded-full text-slate-500 outline-none transition-colors duration-150 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-slate-400 dark:hover:text-white"
                  aria-label={closeLabel}
                >
                  <ChevronUp
                    aria-hidden="true"
                    className={cn("size-3.5", side === "top" && "rotate-180")}
                  />
                </button>

                <PopoverFormCutOutTopIcon />
              </div>
            )}

            <AnimatePresence mode="popLayout">
              {showSuccess ? (
                <motion.div
                  key="success"
                  initial={
                    reduce
                      ? { opacity: 0 }
                      : { y: -16, opacity: 0, filter: "blur(3px)" }
                  }
                  animate={
                    reduce
                      ? { opacity: 1 }
                      : { y: 0, opacity: 1, filter: "blur(0px)" }
                  }
                  transition={transition}
                  className="flex h-full flex-col items-center justify-center rounded-[10px] border border-slate-200/80 bg-white px-4 text-center dark:border-slate-700/70 dark:bg-slate-900"
                >
                  {successChild || <PopoverFormSuccess />}
                </motion.div>
              ) : (
                <motion.div
                  exit={
                    reduce
                      ? { opacity: 0 }
                      : { y: 6, opacity: 0, filter: "blur(3px)" }
                  }
                  transition={transition}
                  key="open-child"
                  style={{ borderRadius: 10 }}
                  className="relative z-20 h-full border border-slate-200/80 bg-white dark:border-slate-700/70 dark:bg-slate-900"
                >
                  {openChild}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function PopoverFormButton({
  loading,
  text = "submit"
}: {
  loading: boolean
  text?: string
}) {
  const reduce = Boolean(useReducedMotion())
  return (
    <button
      type="submit"
      disabled={loading}
      className={cn(
        "ml-auto flex h-7 min-w-20 touch-manipulation items-center justify-center overflow-hidden rounded-lg bg-cyan-600 px-3 font-mono text-xs font-medium text-white outline-none",
        "transition-[transform,background-color] duration-150 ease-snappy hover:bg-cyan-700 active:scale-[0.97] motion-reduce:transition-none",
        "focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:pointer-events-none disabled:opacity-60"
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={`${loading}`}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={
            reduce
              ? { duration: 0.01 }
              : { type: "spring", duration: 0.22, bounce: 0 }
          }
          className="flex w-full items-center justify-center"
        >
          {loading ? (
            <Loader
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <span>{text}</span>
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}

const useClickOutside = (
  ref: RefObject<HTMLElement | null>,
  handleOnClickOutside: (event: MouseEvent | TouchEvent) => void
) => {
  useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Element | null
      if (!ref.current || (target && ref.current.contains(target))) {
        return
      }
      if (target?.closest?.("[data-popover-form-trigger]")) {
        return
      }
      handleOnClickOutside(event)
    }
    document.addEventListener("mousedown", listener)
    document.addEventListener("touchstart", listener)
    return () => {
      document.removeEventListener("mousedown", listener)
      document.removeEventListener("touchstart", listener)
    }
  }, [ref, handleOnClickOutside])
}

export function PopoverFormSuccess({
  title = "Success",
  description = "Thank you for your submission"
}: {
  title?: string
  description?: string
}) {
  return (
    <>
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="-mt-1 shrink-0 text-cyan-500"
        aria-hidden="true"
      >
        <path
          d="M27.6 16C27.6 17.5234 27.3 19.0318 26.717 20.4392C26.1341 21.8465 25.2796 23.1253 24.2025 24.2025C23.1253 25.2796 21.8465 26.1341 20.4392 26.717C19.0318 27.3 17.5234 27.6 16 27.6C14.4767 27.6 12.9683 27.3 11.5609 26.717C10.1535 26.1341 8.87475 25.2796 7.79759 24.2025C6.72043 23.1253 5.86598 21.8465 5.28302 20.4392C4.70007 19.0318 4.40002 17.5234 4.40002 16C4.40002 12.9235 5.62216 9.97301 7.79759 7.79759C9.97301 5.62216 12.9235 4.40002 16 4.40002C19.0765 4.40002 22.027 5.62216 24.2025 7.79759C26.3779 9.97301 27.6 12.9235 27.6 16Z"
          fill="currentColor"
          fillOpacity="0.16"
        />
        <path
          d="M12.1334 16.9667L15.0334 19.8667L19.8667 13.1M27.6 16C27.6 17.5234 27.3 19.0318 26.717 20.4392C26.1341 21.8465 25.2796 23.1253 24.2025 24.2025C23.1253 25.2796 21.8465 26.1341 20.4392 26.717C19.0318 27.3 17.5234 27.6 16 27.6C14.4767 27.6 12.9683 27.3 11.5609 26.717C10.1535 26.1341 8.87475 25.2796 7.79759 24.2025C6.72043 23.1253 5.86598 21.8465 5.28302 20.4392C4.70007 19.0318 4.40002 17.5234 4.40002 16C4.40002 12.9235 5.62216 9.97301 7.79759 7.79759C9.97301 5.62216 12.9235 4.40002 16 4.40002C19.0765 4.40002 22.027 5.62216 24.2025 7.79759C26.3779 9.97301 27.6 12.9235 27.6 16Z"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h3 className="mb-1 mt-2 font-mono text-xs font-semibold text-slate-900 dark:text-white">
        {title}
      </h3>
      <p className="mx-auto max-w-xs text-pretty text-center text-xs text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </>
  )
}

export function PopoverFormSeparator({
  width = "100%",
  height = 2
}: {
  width?: number | string
  height?: number
}) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 right-0 top-[-1px]"
      width={width}
      height={height}
      viewBox="0 0 352 2"
      preserveAspectRatio="none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M0 1H352"
        className="stroke-slate-200 dark:stroke-slate-700"
        strokeDasharray="4 4"
      />
    </svg>
  )
}

function PopoverFormCutOutTopIcon({
  width = 44,
  height = 30
}: {
  width?: number
  height?: number
}) {
  const clipId = useId()
  const aspectRatio = 6 / 12
  const calculatedHeight = width * aspectRatio
  const calculatedWidth = height / aspectRatio

  const finalWidth = Math.min(width, calculatedWidth)
  const finalHeight = Math.min(height, calculatedHeight)

  return (
    <svg
      aria-hidden="true"
      width={finalWidth}
      height={finalHeight}
      viewBox="0 0 6 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="mt-[1px] rotate-90"
      preserveAspectRatio="none"
    >
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M0 2C0.656613 2 1.30679 2.10346 1.91341 2.30448C2.52005 2.5055 3.07124 2.80014 3.53554 3.17157C3.99982 3.54301 4.36812 3.98396 4.6194 4.46927C4.87067 4.95457 5 5.47471 5 6C5 6.52529 4.87067 7.04543 4.6194 7.53073C4.36812 8.01604 3.99982 8.45699 3.53554 8.82843C3.07124 9.19986 2.52005 9.4945 1.91341 9.69552C1.30679 9.89654 0.656613 10 0 10V6V2Z"
          className="fill-slate-100 dark:fill-slate-800"
        />
        <path
          d="M1 12V10C2.06087 10 3.07828 9.57857 3.82843 8.82843C4.57857 8.07828 5 7.06087 5 6C5 4.93913 4.57857 3.92172 3.82843 3.17157C3.07828 2.42143 2.06087 2 1 2V0"
          className="stroke-slate-200 dark:stroke-slate-700"
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id={clipId}>
          <rect width="6" height="12" fill="white" />
        </clipPath>
      </defs>
    </svg>
  )
}

export function PopoverFormCutOutLeftIcon() {
  const clipId = useId()
  return (
    <svg
      aria-hidden="true"
      width="6"
      height="12"
      viewBox="0 0 6 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M0 2C0.656613 2 1.30679 2.10346 1.91341 2.30448C2.52005 2.5055 3.07124 2.80014 3.53554 3.17157C3.99982 3.54301 4.36812 3.98396 4.6194 4.46927C4.87067 4.95457 5 5.47471 5 6C5 6.52529 4.87067 7.04543 4.6194 7.53073C4.36812 8.01604 3.99982 8.45699 3.53554 8.82843C3.07124 9.19986 2.52005 9.4945 1.91341 9.69552C1.30679 9.89654 0.656613 10 0 10V6V2Z"
          className="fill-slate-100 dark:fill-slate-800"
        />
        <path
          d="M1 12V10C2.06087 10 3.07828 9.57857 3.82843 8.82843C4.57857 8.07828 5 7.06087 5 6C5 4.93913 4.57857 3.92172 3.82843 3.17157C3.07828 2.42143 2.06087 2 1 2V0"
          className="stroke-slate-200 dark:stroke-slate-700"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id={clipId}>
          <rect width="6" height="12" fill="white" />
        </clipPath>
      </defs>
    </svg>
  )
}

export function PopoverFormCutOutRightIcon() {
  const clipId = useId()
  return (
    <svg
      aria-hidden="true"
      width="6"
      height="12"
      viewBox="0 0 6 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M0 2C0.656613 2 1.30679 2.10346 1.91341 2.30448C2.52005 2.5055 3.07124 2.80014 3.53554 3.17157C3.99982 3.54301 4.36812 3.98396 4.6194 4.46927C4.87067 4.95457 5 5.47471 5 6C5 6.52529 4.87067 7.04543 4.6194 7.53073C4.36812 8.01604 3.99982 8.45699 3.53554 8.82843C3.07124 9.19986 2.52005 9.4945 1.91341 9.69552C1.30679 9.89654 0.656613 10 0 10V6V2Z"
          className="fill-slate-100 dark:fill-slate-800"
        />
        <path
          d="M1 12V10C2.06087 10 3.07828 9.57857 3.82843 8.82843C4.57857 8.07828 5 7.06087 5 6C5 4.93913 4.57857 3.92172 3.82843 3.17157C3.07828 2.42143 2.06087 2 1 2V0"
          className="stroke-slate-200 dark:stroke-slate-700"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
      <defs>
        <clipPath id={clipId}>
          <rect width="6" height="12" fill="white" />
        </clipPath>
      </defs>
    </svg>
  )
}
