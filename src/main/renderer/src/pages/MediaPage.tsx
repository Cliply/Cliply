import { LandingShell } from "@/components/layout/LandingShell"
import { ExportStatus } from "@/components/media/LocalExportStatus"
import { NativeMediaPlayer } from "@/components/media/NativeMediaPlayer"
import { TrimScrubber } from "@/components/media/TrimScrubber"
import { UnifiedFormatCard } from "@/components/media/UnifiedFormatCard"
import {
  FileDropPhysics,
  type FileDropPhysicsHandle
} from "@/components/ui/file-drop-physics"
import { useT } from "@/lib/i18n"
import {
  displaySize,
  effectiveTrim,
  formatBytes,
  parseStreamFps,
  primaryVideo,
  sourceDuration
} from "@/lib/local-media-format"
import {
  exportActive,
  hasVisibleExportStatus,
  isOutboundDragging,
  useLocalExport
} from "@/lib/stores/localExportStore"
import {
  formatStoredError,
  localMediaActions,
  useLocalMedia
} from "@/lib/stores/localMediaStore"
import { FeedbackCard } from "@/components/video/FeedbackCard"
import { FolderOpen, Loader2, Upload, X } from "lucide-react"
import { motion, useReducedMotion } from "framer-motion"
import { useEffect, useRef, useState, type DragEvent } from "react"

const MIN_TRIM_GAP = 0.1

export default function MediaPage() {
  const t = useT()
  const source = useLocalMedia((s) => s.source)
  const busy = useLocalMedia((s) => s.busy)
  const error = useLocalMedia((s) => s.error)
  const errorCode = useLocalMedia((s) => s.errorCode)
  const errorFallback = useLocalMedia((s) => s.errorFallback)
  const localizedError = formatStoredError(error, errorCode, errorFallback)
  const exporting = useLocalExport((s) => exportActive(s.snapshot) || s.pending)
  const hasExportStatus = useLocalExport((s) => hasVisibleExportStatus(s))

  const playerRef = useRef<HTMLMediaElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const dropPhysicsRef = useRef<FileDropPhysicsHandle>(null)
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reduceMotion = Boolean(useReducedMotion())
  const [dragActive, setDragActive] = useState(false)
  const [dropTransitioning, setDropTransitioning] = useState(false)

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current)
    }
  }, [])

  useEffect(() => {
    headingRef.current?.focus()
    void localMediaActions.refresh()
    const onFocus = () => {
      void localMediaActions.refresh()
    }
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [])

  // Instant keyboard shortcuts (Space play/pause, I/[ set start, O/] set end)
  // with zero animation latency when not focused inside an interactive control.
  useEffect(() => {
    if (!source || busy || exporting) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.isContentEditable ||
          [
            "INPUT",
            "TEXTAREA",
            "SELECT",
            "BUTTON",
            "A",
            "VIDEO",
            "AUDIO"
          ].includes(target.tagName) ||
          target.getAttribute("role") === "combobox" ||
          target.getAttribute("role") === "slider" ||
          target.getAttribute("role") === "tab" ||
          target.getAttribute("role") === "radio")
      ) {
        return
      }
      const media = playerRef.current
      if (!media) return
      const total = sourceDuration(source)
      if (event.key === " ") {
        event.preventDefault()
        if (media.paused) void media.play().catch(() => {})
        else media.pause()
      } else if (
        (event.key === "i" || event.key === "I" || event.key === "[") &&
        total > MIN_TRIM_GAP
      ) {
        const current = effectiveTrim(source, useLocalExport.getState().trim)
        const now = Math.max(
          0,
          Math.min(media.currentTime, current.end - MIN_TRIM_GAP)
        )
        useLocalExport.setState({ trim: { start: now, end: current.end } })
      } else if (
        (event.key === "o" || event.key === "O" || event.key === "]") &&
        total > MIN_TRIM_GAP
      ) {
        const current = effectiveTrim(source, useLocalExport.getState().trim)
        const now = Math.min(
          total,
          Math.max(media.currentTime, current.start + MIN_TRIM_GAP)
        )
        useLocalExport.setState({ trim: { start: current.start, end: now } })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [source, busy, exporting])

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    if (isOutboundDragging()) return
    if (!event.dataTransfer?.types?.includes("Files")) return
    event.preventDefault()
    event.dataTransfer.dropEffect = busy || exporting ? "none" : "copy"
    if (!busy && !exporting && source && !dropTransitioning) setDragActive(true)
  }

  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setDragActive(false)
  }

  const onDrop = (event: DragEvent<HTMLElement>) => {
    if (isOutboundDragging()) return
    event.preventDefault()
    setDragActive(false)
    if (busy || exporting) return
    if (!source || dropTransitioning) {
      dropPhysicsRef.current?.dropFiles(event.dataTransfer?.files ?? null)
      return
    }
    const file = event.dataTransfer?.files?.[0]
    if (file) void localMediaActions.openDroppedFile(file)
  }

  if (!source || dropTransitioning) {
    return (
      <LandingShell
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <main className="w-full max-w-[440px]">
          <h1 ref={headingRef} tabIndex={-1} className="sr-only">
            {t("media.title")}
          </h1>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            className="space-y-4"
          >
            {localizedError && (
              <div aria-live="polite">
                <p
                  role="alert"
                  className="rounded-xl border border-red-300/60 bg-red-50/90 px-4 py-2.5 text-center text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300"
                >
                  {localizedError}
                </p>
              </div>
            )}

            {hasExportStatus && <ExportStatus />}

            <FileDropPhysics
              ref={dropPhysicsRef}
              className="mx-auto"
              dropLabel={t("media.dropLabel")}
              hint={t("media.dropSub")}
              browseLabel={t("media.browseFile")}
              buttonLabel={t("media.open")}
              dropActiveLabel={t("media.dropActive")}
              busy={busy && !dropTransitioning}
              disabled={exporting}
              shouldIgnoreDrag={isOutboundDragging}
              onPick={() => void localMediaActions.open()}
              onUpload={async (file, progress) => {
                if (revealTimerRef.current) {
                  clearTimeout(revealTimerRef.current)
                  revealTimerRef.current = null
                }
                setDropTransitioning(true)
                progress(30)
                const ok = await localMediaActions.openDroppedFile(file)
                if (!ok) {
                  setDropTransitioning(false)
                  const latest = useLocalMedia.getState()
                  throw new Error(
                    formatStoredError(
                      latest.error,
                      latest.errorCode,
                      latest.errorFallback
                    ) || t("media.empty")
                  )
                }
                progress(100)
                revealTimerRef.current = setTimeout(
                  () => {
                    setDropTransitioning(false)
                    revealTimerRef.current = null
                  },
                  reduceMotion ? 40 : 420
                )
              }}
            />

            {busy && !dropTransitioning && (
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-label={t("media.cancel")}
                  onClick={() => void localMediaActions.close()}
                  className="rounded-full px-3 py-1 font-space-grotesk text-xs text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {t("media.cancel")}
                </button>
              </div>
            )}
          </motion.div>
        </main>
      </LandingShell>
    )
  }

  const video = primaryVideo(source)
  const dims = displaySize(video)
  const fps = parseStreamFps(video)
  const headerSpecs = [
    dims
      ? `${dims.width}×${dims.height}${fps ? ` · ${Math.round(fps)}\u00A0fps` : ""}`
      : null,
    video?.codec ? video.codec.toUpperCase() : null,
    source.bytes != null ? formatBytes(source.bytes) : null
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <main
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 xl:h-screen xl:overflow-hidden dark:from-slate-900 dark:via-slate-800 dark:to-slate-900"
    >
      {/* Drop overlay */}
      {dragActive && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-cyan-500 bg-cyan-500/10 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-500/40 bg-white/95 px-5 py-3 font-mono text-sm font-medium text-cyan-800 shadow-2xl dark:bg-slate-900/95 dark:text-cyan-200">
            <Upload className="size-4 text-cyan-500" aria-hidden="true" />
            <span>{t("media.dropOverlay")}</span>
          </div>
        </div>
      )}

      {/* Header leaving center clear for persistent WorkspaceDock */}
      <header className="shrink-0 border-b border-slate-200/50 px-4 pb-3.5 pt-[var(--chrome-top)] backdrop-blur-sm lg:px-6 dark:border-slate-700/50 app-drag">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex min-h-9 max-w-[32%] min-w-0 items-center sm:max-w-[35%] app-no-drag">
            <div className="min-w-0">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="sr-only"
              >
                {t("media.title")}
              </h1>
              <p
                title={source.filename}
                className="truncate font-space-grotesk text-sm font-medium text-slate-900 dark:text-white"
              >
                {source.filename}
              </p>
              {headerSpecs && (
                <p className="truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {headerSpecs}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center app-no-drag">
            {/* Single unified [ Change file | × ] capsule on the top right */}
            <div className="inline-flex h-10 items-center overflow-hidden rounded-xl border border-slate-300/50 bg-white/80 shadow-lg backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/60">
              <button
                type="button"
                disabled={busy || exporting}
                aria-label={t("media.change")}
                title={t("media.change")}
                onClick={() => void localMediaActions.open()}
                className="inline-flex h-full touch-manipulation items-center gap-2 px-3.5 font-space-grotesk text-xs font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-slate-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:text-slate-200 dark:hover:bg-slate-700/70"
              >
                {busy ? (
                  <Loader2
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <FolderOpen className="size-3.5" aria-hidden="true" />
                )}
                <span>{t("media.change")}</span>
              </button>

              <span
                aria-hidden="true"
                className="h-5 w-px bg-slate-200/90 dark:bg-slate-700/80"
              />

              <button
                type="button"
                disabled={exporting}
                aria-label={t(busy ? "media.cancel" : "media.close")}
                title={t(busy ? "media.cancel" : "media.close")}
                onClick={() => void localMediaActions.close()}
                className="inline-flex h-full w-9 touch-manipulation items-center justify-center text-slate-500 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-red-500/10 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:text-slate-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {localizedError && (
        <div
          className="mx-auto mt-3 w-full max-w-7xl px-4 lg:px-6"
          aria-live="polite"
        >
          <p
            role="alert"
            className="rounded-xl border border-red-300/60 bg-red-50/90 px-4 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300"
          >
            {localizedError}
          </p>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4 lg:px-6 lg:py-6">
        <div className="mx-auto my-auto grid w-full max-w-[1360px] grid-cols-1 items-start gap-5 xl:grid-cols-12 lg:gap-6">
          {/* Left 8 Columns: Exact-Fit Video Player + Docked Trim Studio Card */}
          <div className="xl:col-span-8">
            <div className="flex w-full flex-col overflow-hidden rounded-2xl border-2 border-slate-300/50 bg-white/65 shadow-xl backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/45">
              <NativeMediaPlayer
                key={source.sourceId}
                source={source}
                busy={busy}
                mediaRef={playerRef}
                embedded
              />
              <TrimScrubber
                source={source}
                player={playerRef}
                disabled={busy || exporting}
                embedded
              />
            </div>
          </div>

          {/* Right 4 Columns: Community Card + Unified Format & Compress Card */}
          <div className="xl:col-span-4 space-y-4">
            <FeedbackCard />
            <UnifiedFormatCard source={source} busy={busy} />
          </div>
        </div>
      </div>
    </main>
  )
}
