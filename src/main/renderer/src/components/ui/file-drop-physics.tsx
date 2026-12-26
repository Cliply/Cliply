"use client"

import * as React from "react"
import {
  Check,
  FileAudio,
  Film,
  Loader2,
  RotateCw,
  Upload,
  X
} from "lucide-react"
import { cn } from "@/lib/utils"

export interface FileDropPhysicsHandle {
  dropFiles: (files: FileList | File[] | null) => void
}

export interface FileDropPhysicsProps {
  /** Process or inspect a dropped/selected file. Call `progress(0..100)` as it goes. Reject to show the error state. */
  onUpload?: (file: File, progress: (percent: number) => void) => Promise<void>
  /** Optional native picker handler (e.g. Electron main-process dialog). Falls back to hidden `<input type="file">` when omitted. */
  onPick?: () => void | Promise<void>
  title?: string
  /** Primary text inside the dashed dropzone. */
  dropLabel?: string
  /** Subtitle / capability description below the primary text. */
  hint?: string
  /** Pill CTA text inside the dashed dropzone (defaults to "Browse file"). */
  browseLabel?: string
  /** Accessible aria-label on the dropzone button (e.g. "Format local file"). */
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

interface QueuedRow {
  id: string
  file: File
  status: Status
  progress: number
  errorText?: string
}

const CARD_TRANSFORMS = [
  "translate(-78%, -50%) rotate(-8deg)",
  "translate(-50%, -50%) rotate(0deg)",
  "translate(-22%, -50%) rotate(8deg)"
] as const

function UploadIconBadge({ active }: { active: boolean }) {
  return (
    <div className="relative h-14 w-36" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className={cn(
            "absolute left-1/2 top-1/2 grid size-12 place-items-center rounded-xl border transition-[color,background-color,border-color] duration-200 ease-snappy motion-reduce:transition-none",
            "border-slate-200/90 bg-white shadow-sm",
            "dark:border-slate-700/90 dark:bg-slate-900",
            index === 1
              ? "z-10 text-slate-700 dark:text-slate-200"
              : "bg-white/75 dark:bg-slate-900/75",
            active &&
              (index === 1
                ? "border-slate-300 bg-white text-slate-950 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                : "border-slate-300/80 dark:border-slate-600/80")
          )}
          style={{
            transform: CARD_TRANSFORMS[index]
          }}
        >
          {index === 1 ? <Film className="size-5" strokeWidth={1.65} /> : null}
        </div>
      ))}
    </div>
  )
}

const formatSize = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(0)} KB`
      : bytes < 1073741824
        ? `${(bytes / 1048576).toFixed(1)} MB`
        : `${(bytes / 1073741824).toFixed(2)} GB`

export const FileDropPhysics = React.forwardRef<
  FileDropPhysicsHandle,
  FileDropPhysicsProps
>(function FileDropPhysics(
  {
    onUpload,
    onPick,
    dropLabel = "click to open or drop a file",
    hint = "convert, compress, trim, extract audio, or make gifs",
    browseLabel = "browse file",
    buttonLabel = "format local file",
    dropActiveLabel = "drop to open",
    accept,
    maxFiles = 1,
    maxSizeMb,
    busy = false,
    disabled = false,
    shouldIgnoreDrag,
    errorMessage,
    className
  },
  forwardedRef
) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const dragDepthRef = React.useRef(0)
  const [rows, setRows] = React.useState<QueuedRow[]>([])
  const [isDragging, setIsDragging] = React.useState(false)
  const [note, setNote] = React.useState("")
  const alive = React.useRef(true)

  React.useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const patch = React.useCallback((id: string, partial: Partial<QueuedRow>) => {
    setRows((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...partial } : item))
    )
  }, [])

  const start = React.useCallback(
    async (row: QueuedRow) => {
      if (!onUpload) return
      patch(row.id, { status: "uploading", progress: 20, errorText: undefined })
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

      const matchesAccept = (file: File) =>
        !accept ||
        accept.split(",").some((token) => {
          const rule = token.trim().toLowerCase()
          if (!rule) return true
          if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
          if (rule.endsWith("/*")) {
            return file.type.toLowerCase().startsWith(rule.slice(0, -1))
          }
          return file.type.toLowerCase() === rule
        })

      const valid = files.filter(
        (f) =>
          (maxSizeMb == null || f.size <= maxSizeMb * 1048576) &&
          matchesAccept(f)
      )
      const baseRows = maxFiles === 1 ? [] : rows
      const room = Math.max(0, maxFiles - baseRows.length)
      const take = valid.slice(0, room)

      const msgs = [
        files.length - valid.length > 0
          ? maxSizeMb != null
            ? `${files.length - valid.length} skipped (unsupported type or over ${maxSizeMb} mb)`
            : "this file type is not supported here."
          : "",
        valid.length > take.length && maxFiles > 1
          ? `only ${maxFiles} files at a time`
          : ""
      ].filter(Boolean)
      setNote(msgs.join(", "))

      if (take.length === 0) return

      const created = take.map(
        (file): QueuedRow => ({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          status: "uploading",
          progress: 0
        })
      )
      setRows([...baseRows, ...created])
      created.forEach((item) => {
        void start(item)
      })
    },
    [accept, disabled, maxFiles, maxSizeMb, rows, start]
  )

  React.useImperativeHandle(
    forwardedRef,
    () => ({
      dropFiles: (files) => add(files)
    }),
    [add]
  )

  const isUploadingRow = rows.some((r) => r.status === "uploading")
  const isLocked = disabled || busy

  return (
    <section
      className={cn("w-full max-w-[440px] space-y-3 font-space-grotesk", className)}
    >
      <button
        type="button"
        disabled={isLocked || isUploadingRow}
        aria-label={buttonLabel}
        onClick={() => {
          if (isLocked || isUploadingRow) return
          if (onPick) {
            void onPick()
          } else {
            inputRef.current?.click()
          }
        }}
        onDragEnter={(event) => {
          if (shouldIgnoreDrag?.()) return
          if (!event.dataTransfer?.types?.includes("Files")) return
          event.preventDefault()
          event.stopPropagation()
          dragDepthRef.current += 1
          if (!isLocked) setIsDragging(true)
        }}
        onDragOver={(event) => {
          if (shouldIgnoreDrag?.()) return
          if (!event.dataTransfer?.types?.includes("Files")) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = isLocked ? "none" : "copy"
          if (!isLocked) setIsDragging(true)
        }}
        onDragLeave={(event) => {
          if (shouldIgnoreDrag?.()) return
          event.preventDefault()
          event.stopPropagation()
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
          if (
            dragDepthRef.current === 0 ||
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            dragDepthRef.current = 0
            setIsDragging(false)
          }
        }}
        onDrop={(event) => {
          if (shouldIgnoreDrag?.()) return
          event.preventDefault()
          event.stopPropagation()
          dragDepthRef.current = 0
          setIsDragging(false)
          if (isLocked) return
          add(event.dataTransfer?.files ?? null)
        }}
        className={cn(
          "relative flex min-h-[300px] w-full touch-manipulation flex-col items-center justify-center gap-5 overflow-hidden rounded-[22px] border border-dashed px-7 py-10 text-center outline-none",
          "transition-[border-color,background-color,transform] duration-150 ease-snappy active:scale-[0.99] motion-reduce:transition-none",
          "focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900",
          "disabled:cursor-not-allowed disabled:opacity-60",
          isDragging
            ? "border-slate-500 bg-white/80 dark:border-slate-400 dark:bg-slate-800/55"
            : "border-slate-300/90 bg-white/45 hover:border-slate-400 hover:bg-white/65 dark:border-slate-700/90 dark:bg-slate-900/35 dark:hover:border-slate-500/90 dark:hover:bg-slate-900/55"
        )}
      >
        <UploadIconBadge active={isDragging} />

        <div className="space-y-1.5">
          <div className="text-[15px] font-medium tracking-tight text-slate-900 dark:text-white">
            {isDragging ? dropActiveLabel : dropLabel}
          </div>
          {hint && (
            <div className="mx-auto max-w-xs text-pretty text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {hint}
            </div>
          )}
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-slate-300/85 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-slate-600 transition-colors duration-150 dark:border-slate-700/90 dark:bg-slate-900/85 dark:text-slate-300">
          <Upload className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{isDragging ? dropActiveLabel : browseLabel}</span>
        </span>
      </button>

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
          className="text-center text-xs text-red-600 dark:text-red-300"
        >
          {errorMessage || note}
        </p>
      )}

      {rows.length > 0 && (
        <div className="rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-900/75">
          {rows.map((r) => {
            const isVideo =
              r.file.type.startsWith("video/") ||
              /\.(mp4|mov|mkv|webm|avi|m4v)\b/i.test(r.file.name)
            const RowIcon = isVideo ? Film : FileAudio
            return (
              <div
                key={r.id}
                className="flex items-center gap-3 border-b border-slate-200/80 px-3.5 py-2.5 last:border-b-0 dark:border-slate-700/70"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200/80 bg-slate-100/80 text-slate-600 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-300">
                  <RowIcon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {r.file.name}
                  </div>
                  <div className="truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {r.status === "error"
                      ? r.errorText || "could not open file"
                      : `${formatSize(r.file.size)} · ${r.status === "done" ? "ready" : `${Math.round(r.progress)}%`}`}
                  </div>
                </div>
                {r.status === "uploading" ? (
                  <Loader2
                    className="size-4 shrink-0 animate-spin text-slate-500 motion-reduce:animate-none dark:text-slate-400"
                    aria-hidden="true"
                  />
                ) : r.status === "done" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Check className="size-3 text-cyan-500" aria-hidden="true" />
                    ready
                  </span>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void start(r)}
                      aria-label={`Retry ${r.file.name}`}
                      className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <RotateCw className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRows((prev) => prev.filter((item) => item.id !== r.id))
                      }
                      aria-label={`Remove ${r.file.name}`}
                      className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
})

export default FileDropPhysics
