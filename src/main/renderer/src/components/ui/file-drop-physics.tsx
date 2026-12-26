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
  UploadCloud,
  X
} from "lucide-react"
import { cn } from "@/lib/utils"

export interface FileDropPhysicsHandle {
  dropFiles: (files: FileList | File[] | null) => void
}

export interface FileDropPhysicsProps {
  /** Do the upload / local inspection. Call `progress(0..100)` as it goes. Reject to show the error state. */
  onUpload?: (file: File, progress: (percent: number) => void) => Promise<void>
  /** Optional native picker handler (e.g. Electron main-process dialog). Falls back to hidden `<input type="file">` when omitted. */
  onPick?: () => void | Promise<void>
  title?: string
  /** Primary text inside the dashed drop target (defaults to "Drop file here"). */
  dropLabel?: string
  hint?: string
  /** Accessible aria-label on the drop target button (e.g. "Format local file"). */
  buttonLabel?: string
  /** Text displayed when dragging files over the drop target. */
  dropActiveLabel?: string
  /** Comma separated, same format as the input accept attribute. */
  accept?: string
  maxFiles?: number
  /** Optional file-size cap in MiB. Omit for unlimited local media files (multi-GB supported). */
  maxSizeMb?: number
  busy?: boolean
  busyLabel?: string
  disabled?: boolean
  /** Guard to ignore self-initiated outbound OS file drags. */
  shouldIgnoreDrag?: () => boolean
  /** External localized error message (e.g. missing helper or unsupported file). */
  errorMessage?: string | null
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

const ACCENT_PRIMARY = "#06b6d4"
const ACCENT_GLOW = "#38bdf8"
const ACCENT_INDIGO = "#818cf8"
const GRADIENT = `linear-gradient(125deg, #0891b2, ${ACCENT_PRIMARY}, ${ACCENT_INDIGO})`

const formatSize = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(0)} KB`
      : bytes < 1073741824
        ? `${(bytes / 1048576).toFixed(1)} MB`
        : `${(bytes / 1073741824).toFixed(2)} GB`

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
      {Array.from({ length: 14 }).map((_, i) => {
        const angle = (i / 14) * Math.PI * 2
        const radius = 30 + ((i * 17) % 26)
        return (
          <motion.span
            key={i}
            className="absolute -ml-1 -mt-1 size-2 rounded-full"
            style={{
              background: i % 2 ? ACCENT_PRIMARY : ACCENT_INDIGO,
              boxShadow: `0 0 10px ${ACCENT_GLOW}`
            }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: Math.cos(angle) * radius,
              y: Math.sin(angle) * radius,
              opacity: 0,
              scale: 0.2
            }}
            transition={{ duration: 0.8, ease: "easeOut" }}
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
      className="relative grid size-11 shrink-0 place-items-center"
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
          strokeWidth="3"
          className="stroke-slate-200 dark:stroke-slate-700/80"
        />
        <motion.circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          stroke={status === "error" ? "#e11d48" : ACCENT_PRIMARY}
          strokeDasharray={circumference}
          initial={false}
          animate={{
            strokeDashoffset: circumference * (1 - (status === "done" ? 1 : value / 100))
          }}
          transition={
            reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 20 }
          }
        />
      </svg>
      {status === "done" ? (
        <svg
          viewBox="0 0 24 24"
          className="relative size-5 text-cyan-500 dark:text-cyan-400"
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
            transition={{ duration: 0.4, delay: 0.08 }}
          />
        </svg>
      ) : status === "error" ? (
        <span className="relative text-sm font-bold text-red-600 dark:text-red-300">!</span>
      ) : (
        <span className="relative text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {Math.round(value)}
        </span>
      )}
    </span>
  )
}

export const FileDropPhysics = React.forwardRef<FileDropPhysicsHandle, FileDropPhysicsProps>(
  function FileDropPhysics(
    {
      onUpload,
      onPick,
      title = "Format media",
      dropLabel = "Drop file here",
      hint = "Drop a video or audio file here, or click to browse.",
      buttonLabel = "Format local file",
      dropActiveLabel = "Let go to drop",
      accept,
      maxFiles = 1,
      maxSizeMb,
      busy = false,
      busyLabel = "Inspecting file…",
      disabled = false,
      shouldIgnoreDrag,
      errorMessage,
      className
    },
    forwardedRef
  ) {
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
    const rx = useSpring(useTransform(my, [0, 1], [3, -3]), {
      stiffness: 120,
      damping: 18
    })
    const ry = useSpring(useTransform(mx, [0, 1], [-4, 4]), {
      stiffness: 120,
      damping: 18
    })
    const px = useMotionValue(-300)
    const py = useMotionValue(-300)
    const glow = useMotionTemplate`radial-gradient(260px circle at ${px}px ${py}px, rgba(6, 182, 212, 0.16), transparent 70%)`

    const patch = React.useCallback((id: string, partial: Partial<Row>) => {
      setRows((prev) => prev.map((item) => (item.id === id ? { ...item, ...partial } : item)))
    }, [])

    const start = React.useCallback(
      async (row: Row) => {
        if (!onUpload) return
        patch(row.id, { status: "uploading", progress: 14, errorText: undefined })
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
        if (!list || disabled) return
        const files = Array.from(list)
        if (files.length === 0) return

        const okType = (file: File) =>
          !accept ||
          accept.split(",").some((token) => {
            const rule = token.trim().toLowerCase()
            if (!rule) return true
            if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
            if (rule.endsWith("/*")) return file.type.toLowerCase().startsWith(rule.slice(0, -1))
            return file.type.toLowerCase() === rule
          })

        const good = files.filter(
          (f) => (maxSizeMb == null || f.size <= maxSizeMb * 1048576) && okType(f)
        )
        const baseRows = maxFiles === 1 ? [] : rows
        const room = Math.max(0, maxFiles - baseRows.length)
        const take = good.slice(0, room)

        const msgs = [
          files.length - good.length
            ? maxSizeMb != null
              ? `${files.length - good.length} skipped (type or over ${maxSizeMb} MB)`
              : `${files.length - good.length} skipped (unsupported file type)`
            : "",
          good.length > take.length
            ? maxFiles === 1
              ? "1 file at a time"
              : `only ${maxFiles} files at a time`
            : ""
        ].filter(Boolean)
        setNote(msgs.join(", "))

        if (take.length === 0) return

        const made = take.map(
          (file, i): Row => ({
            id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
            file,
            status: "uploading",
            progress: 0,
            tilt: maxFiles === 1 ? 0 : (Math.random() - 0.5) * 3,
            dx: maxFiles === 1 ? 0 : (Math.random() - 0.5) * 12 + (i % 2 ? 4 : -4)
          })
        )
        setRows([...baseRows, ...made])
        made.forEach((m, i) => {
          setTimeout(() => void start(m), reduce ? 0 : 140 + i * 160)
        })
      },
      [accept, disabled, maxFiles, maxSizeMb, reduce, rows, start]
    )

    React.useImperativeHandle(
      forwardedRef,
      () => ({
        dropFiles: (files) => add(files)
      }),
      [add]
    )

    const doneCount = rows.filter((r) => r.status === "done").length
    const total = rows.length
      ? rows.reduce((a, r) => a + (r.status === "done" ? 100 : r.progress), 0) / rows.length
      : 0
    const spring = reduce
      ? { duration: 0.01 }
      : ({ type: "spring", stiffness: 190, damping: 11, mass: 1.05 } as const)

    const isUploadingRow = rows.some((r) => r.status === "uploading")
    const isLocked = disabled || (busy && !rows.length)

    return (
      <div
        className={cn("relative w-full max-w-md font-space-grotesk", className)}
        style={{ perspective: 1100 }}
      >
        {/* Ambient breathing conic-gradient halo */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-[2rem] bg-[conic-gradient(from_40deg,#06b6d4,#818cf8,#38bdf8,#06b6d4)] blur-2xl"
          animate={
            reduce
              ? { opacity: 0.18 }
              : { opacity: over ? 0.58 : [0.16, 0.34, 0.16] }
          }
          transition={{
            duration: over ? 0.3 : 6,
            repeat: over ? 0 : Infinity,
            ease: "easeInOut"
          }}
        />

        <motion.section
          aria-label={title || undefined}
          onPointerMove={(e) => {
            if (reduce) return
            const b = e.currentTarget.getBoundingClientRect()
            if (b.width <= 0 || b.height <= 0) return
            mx.set((e.clientX - b.left) / b.width)
            my.set((e.clientY - b.top) / b.height)
            px.set(e.clientX - b.left)
            py.set(e.clientY - b.top)
          }}
          onPointerLeave={() => {
            mx.set(0.5)
            my.set(0.5)
            px.set(-300)
            py.set(-300)
          }}
          onDragOver={(e) => {
            if (shouldIgnoreDrag?.()) return
            if (!e.dataTransfer?.types?.includes("Files")) return
            e.preventDefault()
            e.stopPropagation()
            e.dataTransfer.dropEffect = isLocked ? "none" : "copy"
            if (!isLocked) setOver(true)
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
            setOver(false)
          }}
          onDrop={(e) => {
            if (shouldIgnoreDrag?.()) return
            e.preventDefault()
            e.stopPropagation()
            setOver(false)
            if (isLocked) return
            add(e.dataTransfer?.files ?? null)
          }}
          style={{
            rotateX: reduce ? 0 : rx,
            rotateY: reduce ? 0 : ry,
            transformStyle: "preserve-3d"
          }}
          initial={{ opacity: 0, y: reduce ? 0 : 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 140, damping: 18 }}
          className="relative rounded-2xl border border-slate-200/90 bg-white/95 p-6 text-slate-900 shadow-[0_40px_70px_-35px_rgba(6,182,212,0.45)] backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-100 dark:shadow-[0_40px_70px_-35px_rgba(6,182,212,0.38)]"
        >
          {!reduce && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl"
              style={{ background: glow }}
            />
          )}

          <header
            className="relative flex items-baseline justify-between gap-2"
            style={{ transform: "translateZ(20px)" }}
          >
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h2>
            <p
              aria-live="polite"
              className="text-xs tabular-nums text-slate-500 dark:text-slate-400"
            >
              {rows.length
                ? `${doneCount} of ${rows.length} done`
                : maxFiles === 1
                  ? "1 file"
                  : `Up to ${maxFiles} files`}
            </p>
          </header>

          {/* Squarish drop target */}
          <motion.button
            type="button"
            disabled={isLocked || isUploadingRow}
            onClick={() => {
              if (isLocked || isUploadingRow) return
              if (onPick) {
                void onPick()
              } else {
                inputRef.current?.click()
              }
            }}
            aria-label={busy && !rows.length ? busyLabel : buttonLabel}
            animate={{
              scale: over && !reduce ? 1.04 : 1,
              borderRadius: over && !reduce ? 36 : 18
            }}
            whileHover={reduce || isLocked ? undefined : { scale: 1.015 }}
            whileTap={reduce || isLocked ? undefined : { scale: 0.97 }}
            transition={{ type: "spring", stiffness: 300, damping: 14 }}
            className={cn(
              "relative mt-4 grid min-h-48 w-full touch-manipulation place-items-center overflow-hidden border-2 border-dashed px-5 py-8 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed",
              over
                ? "border-cyan-500 bg-cyan-500/10 dark:border-cyan-400 dark:bg-cyan-400/15"
                : "border-slate-300/80 bg-slate-100/65 hover:border-cyan-500/60 dark:border-slate-700/80 dark:bg-slate-800/55 dark:hover:border-cyan-400/60"
            )}
            style={{ transform: "translateZ(14px)", borderRadius: 18 }}
          >
            {!reduce &&
              [0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-500/35 dark:border-cyan-400/30"
                  animate={{
                    scale: over ? [0.6, 2.6] : [0.5, 1.8],
                    opacity: over ? [0.7, 0] : [0.24, 0]
                  }}
                  transition={{
                    duration: over ? 1.1 : 3,
                    repeat: Infinity,
                    delay: i * (over ? 0.35 : 1),
                    ease: "easeOut"
                  }}
                />
              ))}

            <span className="relative flex flex-col items-center gap-2.5">
              <motion.span
                animate={
                  reduce
                    ? undefined
                    : { y: over ? [0, -8, 0] : [0, -4, 0] }
                }
                transition={{
                  duration: over ? 0.7 : 2.4,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="grid size-12 place-items-center rounded-2xl text-white shadow-[0_10px_24px_-6px_rgba(6,182,212,0.75)]"
                style={{ background: GRADIENT }}
              >
                {busy && !rows.length ? (
                  <Loader2
                    className="size-6 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <UploadCloud className="size-6" aria-hidden="true" />
                )}
              </motion.span>
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {busy && !rows.length
                  ? busyLabel
                  : over
                    ? dropActiveLabel
                    : dropLabel}
              </span>
              <span className="max-w-xs text-pretty text-xs text-slate-500 dark:text-slate-400">
                {hint}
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
              onChange={(e) => {
                add(e.target.files)
                e.target.value = ""
              }}
            />
          )}

          {(note || errorMessage) && (
            <p
              role="alert"
              aria-live="polite"
              className="relative mt-2.5 text-xs text-red-600 dark:text-red-300"
            >
              {errorMessage || note}
            </p>
          )}

          {rows.length > 1 && (
            <div
              className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              role="progressbar"
              aria-label="Total progress"
              aria-valuenow={Math.round(total)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ background: GRADIENT }}
                animate={{ width: `${total}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 20 }}
              />
            </div>
          )}

          {/* Files fall in from above with physics bounce */}
          {rows.length > 0 && (
            <Reorder.Group
              axis="y"
              values={rows}
              onReorder={setRows}
              className="relative mt-3.5 space-y-2"
              style={{ transform: "translateZ(10px)" }}
            >
              <AnimatePresence initial={false}>
                {rows.map((r, i) => {
                  const Icon = kindOf(r.file)
                  return (
                    <Reorder.Item
                      key={r.id}
                      value={r}
                      layout="position"
                      initial={{
                        opacity: 0,
                        y: reduce ? 0 : -260,
                        rotate: reduce ? 0 : (r.tilt || 1.2) * -8,
                        scale: reduce ? 1 : 1.25
                      }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        x: reduce ? 0 : r.dx,
                        rotate: reduce ? 0 : r.tilt,
                        scale: 1
                      }}
                      exit={{
                        opacity: 0,
                        x: reduce ? 0 : 160,
                        rotate: reduce ? 0 : 12,
                        scale: 0.8,
                        transition: { duration: 0.25 }
                      }}
                      transition={{
                        ...spring,
                        delay: reduce ? 0 : Math.min(i, 5) * 0.04
                      }}
                      whileHover={
                        reduce
                          ? undefined
                          : { x: 0, rotate: 0, scale: 1.02, zIndex: 5 }
                      }
                      whileDrag={
                        reduce
                          ? undefined
                          : {
                              scale: 1.06,
                              rotate: 0,
                              zIndex: 20,
                              boxShadow: "0 24px 40px rgba(0,0,0,0.3)"
                            }
                      }
                      className={cn(
                        "relative flex list-none items-center gap-3 rounded-xl border bg-slate-50/95 p-3 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.25)] dark:bg-slate-950/75",
                        maxFiles > 1 && "cursor-grab active:cursor-grabbing",
                        r.status === "error"
                          ? "border-red-500/60"
                          : r.status === "done"
                            ? "border-cyan-500/50"
                            : "border-slate-200/90 dark:border-slate-700/80"
                      )}
                    >
                      {r.status === "done" && !reduce && <Burst />}
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-200/75 text-cyan-600 dark:bg-slate-800 dark:text-cyan-400">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">
                          {r.file.name}
                        </span>
                        <span className="block truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {r.status === "error"
                            ? r.errorText || "Inspection failed. Nothing was changed."
                            : r.status === "done"
                              ? `${formatSize(r.file.size)} · ready`
                              : `${formatSize(r.file.size)} · inspecting`}
                        </span>
                      </span>
                      <Ring value={r.progress} status={r.status} />
                      {r.status === "error" && (
                        <motion.button
                          type="button"
                          onClick={() => void start(r)}
                          aria-label={`Retry ${r.file.name}`}
                          initial={{ scale: 0.85, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1, rotate: [0, -20, 0] }}
                          className="grid size-10 shrink-0 touch-manipulation place-items-center rounded-lg text-cyan-600 outline-none hover:bg-slate-200/70 focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-cyan-400 dark:hover:bg-slate-800"
                        >
                          <RotateCw className="size-4" aria-hidden="true" />
                        </motion.button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => prev.filter((y) => y.id !== r.id))
                        }
                        aria-label={`Remove ${r.file.name}`}
                        className="grid size-10 shrink-0 touch-manipulation place-items-center rounded-lg text-slate-400 outline-none hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-cyan-500 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <X className="size-4" aria-hidden="true" />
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
)

export default FileDropPhysics
