"use client"

import * as React from "react"
import {
  AnimatePresence,
  Reorder,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform
} from "framer-motion"
import {
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  Film,
  Loader2,
  RotateCw,
  SlidersHorizontal,
  UploadCloud,
  X
} from "lucide-react"
import { cn } from "@/lib/utils"

export interface FileDropPhysicsProps {
  /** Process or upload a dropped/selected file. Call `progress(0..100)` as it goes. Reject to show the error state. */
  onUpload?: (file: File, progress: (percent: number) => void) => Promise<void>
  /** Optional native picker handler (e.g. Electron main-process dialog). Falls back to hidden `<input type="file">` when omitted. */
  onPick?: () => void | Promise<void>
  title?: string
  hint?: string
  /** Accessible & visible primary action label on the drop target (e.g. "Format local file"). */
  buttonLabel?: string
  /** Text displayed when dragging files over the drop target. */
  dropActiveLabel?: string
  /** Comma separated, same format as the input accept attribute. */
  accept?: string
  maxFiles?: number
  /** Optional file-size cap in MiB. Omit for unlimited local media files (multi-GB supported). */
  maxSizeMb?: number
  /** Compact layout for inline hero placement below a search bar. */
  compact?: boolean
  busy?: boolean
  busyLabel?: string
  disabled?: boolean
  /** Guard to ignore self-initiated outbound OS file drags. */
  shouldIgnoreDrag?: () => boolean
  /** External localized error banner (e.g. missing helper or unsupported file). */
  errorMessage?: string | null
  /** Optional secondary actions (e.g. "Return to formatter", "Cancel"). */
  actions?: React.ReactNode
  className?: string
}

type Status = "uploading" | "done" | "error"

interface Row {
  id: string
  file: File
  status: Status
  progress: number
  tilt: number
  dx: number
  errorText?: string
}

const ACCENT_CYAN = "#06b6d4"
const ACCENT_TEAL = "#0891b2"
const BADGE_GRADIENT = "linear-gradient(135deg, #0891b2, #06b6d4)"

const formatSize = (bytes: number) =>
  bytes < 1024
    ? `${bytes}\u00A0B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(0)}\u00A0KB`
      : bytes < 1073741824
        ? `${(bytes / 1048576).toFixed(1)}\u00A0MB`
        : `${(bytes / 1073741824).toFixed(2)}\u00A0GB`

const kindOf = (file: File) => {
  const lower = `${file.type} ${file.name}`.toLowerCase()
  if (file.type.startsWith("video/") || /\.(mp4|mov|mkv|webm|avi|m4v|ts|flv)\b/.test(lower)) {
    return Film
  }
  if (file.type.startsWith("audio/") || /\.(mp3|m4a|wav|flac|opus|ogg|aac)\b/.test(lower)) {
    return FileAudio
  }
  if (file.type.startsWith("image/") || /\.gif\b/.test(lower)) {
    return FileImage
  }
  if (file.type === "application/pdf" || file.type.startsWith("text/")) {
    return FileText
  }
  if (/\b(zip|rar|7z|tar|gz)\b/.test(lower)) {
    return FileArchive
  }
  return FileIcon
}

function Burst() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 z-10">
      {Array.from({ length: 12 }).map((_, i) => {
        const angle = (i / 12) * Math.PI * 2
        const radius = 26 + ((i * 15) % 22)
        return (
          <motion.span
            key={i}
            className="absolute -ml-1 -mt-1 size-1.5 rounded-full"
            style={{
              background: i % 2 ? ACCENT_CYAN : "#10b981"
            }}
            initial={{ x: 0, y: 0, opacity: 0.95, scale: 1 }}
            animate={{
              x: Math.cos(angle) * radius,
              y: Math.sin(angle) * radius,
              opacity: 0,
              scale: 0.25
            }}
            transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
          />
        )
      })}
    </span>
  )
}

function Ring({ value, status }: { value: number; status: Status }) {
  const reduce = useReducedMotion()
  const radius = 14
  const circumference = 2 * Math.PI * radius
  return (
    <span
      className="relative grid size-10 shrink-0 place-items-center"
      role="img"
      aria-label={
        status === "done"
          ? "Ready"
          : status === "error"
            ? "Failed"
            : `${Math.round(value)} percent`
      }
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          strokeWidth="2.75"
          className="stroke-slate-200 dark:stroke-slate-700"
        />
        <motion.circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          strokeWidth="2.75"
          strokeLinecap="round"
          stroke={status === "error" ? "#e11d48" : status === "done" ? "#10b981" : ACCENT_CYAN}
          strokeDasharray={circumference}
          initial={false}
          animate={{
            strokeDashoffset: circumference * (1 - (status === "done" ? 1 : value / 100))
          }}
          transition={
            reduce ? { duration: 0 } : { type: "spring", stiffness: 150, damping: 22 }
          }
        />
      </svg>
      {status === "done" ? (
        <svg
          viewBox="0 0 24 24"
          className="relative size-4 text-emerald-600 dark:text-emerald-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            initial={{ pathLength: reduce ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          />
        </svg>
      ) : status === "error" ? (
        <span className="relative font-mono text-xs font-bold text-red-600 dark:text-red-300">
          !
        </span>
      ) : (
        <span className="relative font-mono text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {Math.round(value)}
        </span>
      )}
    </span>
  )
}

export function FileDropPhysics({
  onUpload,
  onPick,
  title,
  hint = "or drag & drop a video or audio file here",
  buttonLabel = "Format local file",
  dropActiveLabel = "Drop to open in formatter",
  accept,
  maxFiles = 1,
  maxSizeMb,
  compact = false,
  busy = false,
  busyLabel = "Inspecting file…",
  disabled = false,
  shouldIgnoreDrag,
  errorMessage,
  actions,
  className
}: FileDropPhysicsProps) {
  const reduce = useReducedMotion()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [rows, setRows] = React.useState<Row[]>([])
  const [over, setOver] = React.useState(false)
  const [note, setNote] = React.useState("")
  const alive = React.useRef(true)

  React.useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const rx = useSpring(useTransform(my, [0, 1], [2.4, -2.4]), {
    stiffness: 150,
    damping: 20
  })
  const ry = useSpring(useTransform(mx, [0, 1], [-3, 3]), {
    stiffness: 150,
    damping: 20
  })
  const px = useMotionValue(-300)
  const py = useMotionValue(-300)
  const glow = useMotionTemplate`radial-gradient(240px circle at ${px}px ${py}px, rgba(6, 182, 212, 0.14), transparent 72%)`

  const patch = React.useCallback((id: string, partial: Partial<Row>) => {
    setRows((prev) => prev.map((item) => (item.id === id ? { ...item, ...partial } : item)))
  }, [])

  const start = React.useCallback(
    async (row: Row) => {
      if (!onUpload) return
      patch(row.id, { status: "uploading", progress: 18, errorText: undefined })
      try {
        await onUpload(row.file, (pct) => {
          if (alive.current) {
            patch(row.id, { progress: Math.max(0, Math.min(100, pct)) })
          }
        })
        if (alive.current) {
          patch(row.id, { status: "done", progress: 100 })
        }
      } catch (err) {
        if (alive.current) {
          patch(row.id, {
            status: "error",
            errorText: err instanceof Error ? err.message : undefined
          })
        }
      }
    },
    [onUpload, patch]
  )

  const add = React.useCallback(
    (list: FileList | File[] | null) => {
      if (!list || disabled || busy) return
      const files = Array.from(list)
      if (files.length === 0) return

      const matchesAccept = (file: File) =>
        !accept ||
        accept.split(",").some((token) => {
          const rule = token.trim().toLowerCase()
          if (!rule) return true
          if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
          if (rule.endsWith("/*")) return file.type.toLowerCase().startsWith(rule.slice(0, -1))
          return file.type.toLowerCase() === rule
        })

      const withinSize = (file: File) =>
        maxSizeMb == null || file.size <= maxSizeMb * 1048576

      const valid = files.filter((f) => withinSize(f) && matchesAccept(f))
      const baseRows = maxFiles === 1 ? [] : rows
      const room = Math.max(0, maxFiles - baseRows.length)
      const take = valid.slice(0, room)

      const messages = [
        files.length - valid.length > 0
          ? maxSizeMb != null
            ? `${files.length - valid.length} skipped (unsupported type or over ${maxSizeMb}\u00A0MB)`
            : `${files.length - valid.length} skipped (unsupported file type)`
          : "",
        valid.length > take.length && maxFiles > 1
          ? `Up to ${maxFiles} files at once`
          : ""
      ].filter(Boolean)
      setNote(messages.join(" · "))

      if (take.length === 0) return

      const created = take.map(
        (file, index): Row => ({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          status: "uploading",
          progress: 12,
          tilt: (Math.random() - 0.5) * 2.2,
          dx: maxFiles === 1 ? 0 : (Math.random() - 0.5) * 8 + (index % 2 ? 3 : -3)
        })
      )
      setRows([...baseRows, ...created])
      created.forEach((row, index) => {
        if (index === 0) {
          void start(row)
        } else {
          setTimeout(() => void start(row), index * 120)
        }
      })
    },
    [accept, busy, disabled, maxFiles, maxSizeMb, rows, start]
  )

  const doneCount = rows.filter((r) => r.status === "done").length
  const total = rows.length
    ? rows.reduce((acc, r) => acc + (r.status === "done" ? 100 : r.progress), 0) / rows.length
    : 0
  const itemSpring = reduce
    ? { duration: 0.01 }
    : ({ type: "spring", stiffness: 240, damping: 20, mass: 0.9 } as const)

  const handleTriggerClick = () => {
    if (disabled || busy) return
    if (onPick) {
      void onPick()
    } else {
      inputRef.current?.click()
    }
  }

  const isLocked = disabled || busy

  return (
    <div
      className={cn("relative w-full", compact ? "max-w-2xl" : "max-w-lg", className)}
      style={{ perspective: 1100 }}
    >
      <motion.section
        aria-label={title || undefined}
        onPointerMove={(event) => {
          if (reduce) return
          const bounds = event.currentTarget.getBoundingClientRect()
          if (bounds.width <= 0 || bounds.height <= 0) return
          mx.set((event.clientX - bounds.left) / bounds.width)
          my.set((event.clientY - bounds.top) / bounds.height)
          px.set(event.clientX - bounds.left)
          py.set(event.clientY - bounds.top)
        }}
        onPointerLeave={() => {
          mx.set(0.5)
          my.set(0.5)
          px.set(-300)
          py.set(-300)
        }}
        onDragOver={(event) => {
          if (shouldIgnoreDrag?.()) return
          if (!event.dataTransfer?.types?.includes("Files")) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = isLocked ? "none" : "copy"
          if (!isLocked) setOver(true)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
          setOver(false)
        }}
        onDrop={(event) => {
          if (shouldIgnoreDrag?.()) return
          event.preventDefault()
          event.stopPropagation()
          setOver(false)
          if (isLocked) return
          add(event.dataTransfer?.files ?? null)
        }}
        style={{
          rotateX: reduce ? 0 : rx,
          rotateY: reduce ? 0 : ry,
          transformStyle: "preserve-3d"
        }}
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        className={cn(
          "relative rounded-2xl border-2 transition-colors duration-150",
          "border-slate-200/80 bg-white/80 text-slate-900 backdrop-blur-sm",
          "dark:border-slate-700/70 dark:bg-slate-800/65 dark:text-slate-100",
          over && "border-cyan-500/80 bg-cyan-50/70 dark:border-cyan-400/70 dark:bg-slate-800/85",
          compact ? "p-3" : "p-5"
        )}
      >
        {!reduce && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{ background: glow }}
          />
        )}

        {title && !compact && (
          <header
            className="relative mb-3 flex items-baseline justify-between gap-2"
            style={{ transform: "translateZ(16px)" }}
          >
            <h2 className="text-balance font-space-grotesk text-base font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h2>
            {maxFiles > 1 && (
              <p aria-live="polite" className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {rows.length ? `${doneCount}/${rows.length}` : `${maxFiles} max`}
              </p>
            )}
          </header>
        )}

        {/* Physics Drop Target */}
        <motion.button
          type="button"
          disabled={isLocked}
          onClick={handleTriggerClick}
          aria-label={busy ? busyLabel : buttonLabel}
          animate={{ scale: over && !reduce ? 1.02 : 1 }}
          whileHover={reduce || isLocked ? undefined : { scale: 1.008 }}
          whileTap={reduce || isLocked ? undefined : { scale: 0.98 }}
          transition={{ type: "spring", stiffness: 360, damping: 24 }}
          style={{ transform: "translateZ(12px)" }}
          className={cn(
            "group relative grid w-full touch-manipulation place-items-center overflow-hidden rounded-xl border-2 border-dashed text-center outline-none transition-colors duration-150",
            "focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900",
            "disabled:cursor-not-allowed disabled:opacity-65",
            compact ? "min-h-[76px] px-4 py-3" : "min-h-40 px-5 py-7",
            over
              ? "border-cyan-500 bg-cyan-500/10 dark:border-cyan-400 dark:bg-cyan-500/15"
              : "border-slate-300/80 bg-slate-50/70 hover:border-cyan-500/60 hover:bg-cyan-500/[0.04] dark:border-slate-700/80 dark:bg-slate-900/40 dark:hover:border-cyan-400/60"
          )}
        >
          {/* Active drag-over ripple rings (zero idle CPU) */}
          {!reduce &&
            over &&
            [0, 1].map((i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-500/40 dark:border-cyan-400/40"
                initial={{ scale: 0.65, opacity: 0.65 }}
                animate={{ scale: 2.2, opacity: 0 }}
                transition={{
                  duration: 1.05,
                  repeat: Infinity,
                  delay: i * 0.45,
                  ease: "easeOut"
                }}
              />
            ))}

          <span
            className={cn(
              "relative flex items-center",
              compact ? "flex-row gap-3 text-left" : "flex-col gap-2.5 text-center"
            )}
          >
            <motion.span
              animate={reduce ? undefined : { y: over ? -3 : 0, scale: over ? 1.06 : 1 }}
              transition={{ type: "spring", stiffness: 360, damping: 20 }}
              style={{
                background: BADGE_GRADIENT,
                boxShadow: `0 10px 22px -8px ${ACCENT_TEAL}99`
              }}
              className={cn(
                "grid shrink-0 place-items-center rounded-xl text-white",
                compact ? "size-9" : "size-12 rounded-2xl"
              )}
            >
              {busy ? (
                <Loader2
                  className={cn("animate-spin motion-reduce:animate-none", compact ? "size-4" : "size-5")}
                  aria-hidden="true"
                />
              ) : over ? (
                <UploadCloud className={compact ? "size-4" : "size-5"} aria-hidden="true" />
              ) : (
                <SlidersHorizontal className={compact ? "size-4" : "size-5"} aria-hidden="true" />
              )}
            </motion.span>

            <span className={cn("min-w-0", compact ? "flex flex-col" : "flex flex-col items-center gap-1")}>
              <span className="font-mono text-xs font-semibold text-slate-900 group-hover:text-cyan-700 dark:text-white dark:group-hover:text-cyan-300">
                {busy ? busyLabel : over ? dropActiveLabel : buttonLabel}
              </span>
              {hint && (
                <span className="text-pretty font-mono text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {hint}
                </span>
              )}
            </span>
          </span>
        </motion.button>

        {!onPick && (
          <input
            ref={inputRef}
            type="file"
            multiple={maxFiles > 1}
            accept={accept}
            hidden
            aria-label={buttonLabel}
            onChange={(event) => {
              add(event.target.files)
              event.target.value = ""
            }}
          />
        )}

        {actions && (
          <div
            className="relative mt-2.5 flex flex-wrap items-center justify-center gap-2"
            style={{ transform: "translateZ(10px)" }}
          >
            {actions}
          </div>
        )}

        {(note || errorMessage) && (
          <p
            role="alert"
            aria-live="polite"
            className="relative mt-2.5 rounded-xl border border-red-300/60 bg-red-50/85 px-3 py-2 text-center text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/35 dark:text-red-300"
          >
            {errorMessage || note}
          </p>
        )}

        {rows.length > 1 && (
          <div
            className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/70"
            role="progressbar"
            aria-label="Total progress"
            aria-valuenow={Math.round(total)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <motion.div
              className="h-full w-full origin-left rounded-full"
              style={{ background: BADGE_GRADIENT }}
              initial={false}
              animate={{ scaleX: Math.max(0, Math.min(1, total / 100)) }}
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 160, damping: 24 }}
            />
          </div>
        )}

        {/* Physics file cards when files are dropped */}
        {rows.length > 0 && (
          <Reorder.Group
            axis="y"
            values={rows}
            onReorder={setRows}
            className="relative mt-3 space-y-2"
            style={{ transform: "translateZ(10px)" }}
          >
            <AnimatePresence initial={false}>
              {rows.map((row, index) => {
                const Icon = kindOf(row.file)
                return (
                  <Reorder.Item
                    key={row.id}
                    value={row}
                    layout="position"
                    initial={
                      reduce
                        ? { opacity: 0 }
                        : { opacity: 0, y: -36, rotate: row.tilt * -3, scale: 0.96 }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                      x: reduce ? 0 : row.dx,
                      rotate: reduce ? 0 : row.tilt,
                      scale: 1
                    }}
                    exit={
                      reduce
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            x: 64,
                            scale: 0.94,
                            transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] }
                          }
                    }
                    transition={{
                      ...itemSpring,
                      delay: reduce ? 0 : Math.min(index, 4) * 0.035
                    }}
                    whileHover={reduce ? undefined : { x: 0, rotate: 0, scale: 1.01, zIndex: 5 }}
                    whileDrag={reduce ? undefined : { scale: 1.03, rotate: 0, zIndex: 20 }}
                    className={cn(
                      "relative flex list-none items-center gap-3 rounded-xl border bg-white/95 p-2.5 dark:bg-slate-900/90",
                      maxFiles > 1 && "cursor-grab active:cursor-grabbing",
                      row.status === "error"
                        ? "border-red-400/70 dark:border-red-500/50"
                        : row.status === "done"
                          ? "border-emerald-400/60 dark:border-emerald-500/40"
                          : "border-slate-200/80 dark:border-slate-700/80"
                    )}
                  >
                    {row.status === "done" && !reduce && <Burst />}
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-xs font-medium text-slate-900 dark:text-white">
                        {row.file.name}
                      </span>
                      <span className="block truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {row.status === "error"
                          ? row.errorText || "Could not open file"
                          : row.status === "done"
                            ? `${formatSize(row.file.size)} · ready`
                            : `${formatSize(row.file.size)} · inspecting…`}
                      </span>
                    </span>
                    <Ring value={row.progress} status={row.status} />
                    {row.status === "error" && (
                      <motion.button
                        type="button"
                        onClick={() => void start(row)}
                        aria-label={`Retry ${row.file.name}`}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.16 }}
                        className="grid size-8 shrink-0 touch-manipulation place-items-center rounded-lg text-cyan-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-cyan-400 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="size-3.5" aria-hidden="true" />
                      </motion.button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((item) => item.id !== row.id))}
                      aria-label={`Remove ${row.file.name}`}
                      className="grid size-8 shrink-0 touch-manipulation place-items-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-cyan-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </Reorder.Item>
                )
              })}
            </AnimatePresence>
          </Reorder.Group>
        )}
      </motion.section>
    </div>
  )
}

export default FileDropPhysics
