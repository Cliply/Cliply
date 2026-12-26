import { DownloadsToggle } from "@/components/downloads/DownloadsToggle"
import { ExportStatus } from "@/components/media/LocalExportStatus"
import { NativeMediaPlayer } from "@/components/media/NativeMediaPlayer"
import { TrimScrubber } from "@/components/media/TrimScrubber"
import { UnifiedFormatCard } from "@/components/media/UnifiedFormatCard"
import { Button } from "@/components/ui/button"
import {
  FileDropPhysics,
  type FileDropPhysicsHandle
} from "@/components/ui/file-drop-physics"
import { LocaleToggle } from "@/components/ui/locale-toggle"
import { ModeToggle } from "@/components/ui/mode-toggle"
import { useT } from "@/lib/i18n"
import {
  displaySize,
  effectiveTrim,
  formatBytes,
  formatClock,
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
import { formatStoredError, localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { ArrowLeft, FolderOpen, Loader2, Upload, X } from "lucide-react"
import { useReducedMotion } from "framer-motion"
import { useEffect, useRef, useState, type DragEvent } from "react"
import { Link } from "react-router-dom"

const MIN_TRIM_GAP = 0.1

function MediaWorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex w-full max-w-7xl flex-1 flex-col xl:flex-row xl:overflow-hidden"
    >
      <div className="flex w-full flex-col gap-3 p-4 xl:w-2/3 lg:p-5">
        <div className="h-11 animate-pulse rounded-2xl border-2 border-slate-300/40 bg-white/60 motion-reduce:animate-none dark:border-slate-700/40 dark:bg-slate-800/40" />
        <div className="min-h-[260px] flex-1 animate-pulse rounded-2xl border-2 border-slate-300/40 bg-slate-900/80 motion-reduce:animate-none dark:border-slate-700/40" />
        <div className="h-28 animate-pulse rounded-2xl border-2 border-slate-300/40 bg-white/60 motion-reduce:animate-none dark:border-slate-700/40 dark:bg-slate-800/40" />
      </div>
      <div className="flex w-full flex-col border-t border-slate-200/50 p-4 xl:w-1/3 xl:border-t-0 xl:border-l lg:p-5 dark:border-slate-700/50">
        <div className="h-80 animate-pulse rounded-2xl border-2 border-slate-300/40 bg-white/60 motion-reduce:animate-none dark:border-slate-700/40 dark:bg-slate-800/40" />
      </div>
    </div>
  )
}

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
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "VIDEO", "AUDIO"].includes(target.tagName) ||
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
      } else if ((event.key === "i" || event.key === "I" || event.key === "[") && total > MIN_TRIM_GAP) {
        const current = effectiveTrim(source, useLocalExport.getState().trim)
        const now = Math.max(0, Math.min(media.currentTime, current.end - MIN_TRIM_GAP))
        useLocalExport.setState({ trim: { start: now, end: current.end } })
      } else if ((event.key === "o" || event.key === "O" || event.key === "]") && total > MIN_TRIM_GAP) {
        const current = effectiveTrim(source, useLocalExport.getState().trim)
        const now = Math.min(total, Math.max(media.currentTime, current.start + MIN_TRIM_GAP))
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

  const video = primaryVideo(source)
  const dims = displaySize(video)
  const fps = parseStreamFps(video)
  const knownDuration = sourceDuration(source)

  return (
    <main
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 xl:h-screen xl:overflow-hidden dark:from-slate-900 dark:via-slate-800 dark:to-slate-900"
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

      {/* Header matching MediaHeader & macOS hiddenInset WindowTitlebar */}
      <header className="shrink-0 border-b border-slate-200/50 px-4 pb-3.5 pt-[var(--header-top)] backdrop-blur-sm lg:px-6 lg:pt-[var(--chrome-top)] dark:border-slate-700/50 app-drag">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 app-no-drag">
            <Button variant="ghost" size="icon" asChild className="shrink-0 rounded-xl">
              <Link to="/" aria-label={t("media.back")} title={t("media.back")}>
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
            </Button>

            <div className="min-w-0">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="truncate font-mono text-sm font-medium text-slate-900 outline-none dark:text-white"
              >
                {t("media.title")}
              </h1>
              {source && (
                <p
                  title={source.filename}
                  className="truncate font-mono text-xs text-slate-500 dark:text-slate-400"
                >
                  {source.filename}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 app-no-drag">
            {source && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || exporting}
                onClick={() => void localMediaActions.open()}
                className="touch-manipulation rounded-xl font-mono text-xs transition-[transform,border-color,background-color] duration-150 ease-snappy active:scale-[0.97] motion-reduce:transition-none"
              >
                {busy ? (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <FolderOpen className="size-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{t("media.change")}</span>
              </Button>
            )}
            {(source || busy) && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={exporting}
                aria-label={t(busy ? "media.cancel" : "media.close")}
                title={t(busy ? "media.cancel" : "media.close")}
                onClick={() => void localMediaActions.close()}
                className="touch-manipulation rounded-xl transition-[transform,background-color] duration-150 ease-snappy active:scale-[0.97] motion-reduce:transition-none"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            )}
            <DownloadsToggle />
            <LocaleToggle />
            <ModeToggle />
          </div>
        </div>
      </header>

      {localizedError && (
        <div className="mx-auto mt-3 w-full max-w-7xl px-4 lg:px-6" aria-live="polite">
          <p
            role="alert"
            className="rounded-xl border border-red-300/60 bg-red-50/90 px-4 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300"
          >
            {localizedError}
          </p>
        </div>
      )}

      {source && !dropTransitioning ? (
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col xl:flex-row xl:overflow-hidden">
          {/* Left 2/3 Column: Metadata Strip + Native Preview + Scrubber Trim */}
          <div className="flex w-full flex-col gap-3 p-4 pb-20 xl:w-2/3 xl:overflow-y-auto lg:p-5 lg:pb-20">
            {/* Compact Source Specs Card */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-slate-300/50 bg-white/65 px-4 py-2.5 font-mono text-xs backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/45">
              <span
                title={source.filename}
                className="min-w-0 flex-1 truncate font-medium text-slate-900 dark:text-white"
              >
                {source.filename}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                {dims && (
                  <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-700/70">
                    {dims.width}×{dims.height}
                    {fps ? ` · ${Math.round(fps)}\u00A0fps` : ""}
                  </span>
                )}
                {video?.codec && (
                  <span translate="no" className="rounded-md bg-slate-200/70 px-1.5 py-0.5 uppercase dark:bg-slate-700/70">
                    {video.codec}
                  </span>
                )}
                {knownDuration > 0 && (
                  <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-700/70">
                    {formatClock(knownDuration, false)}
                  </span>
                )}
                {source.bytes != null && (
                  <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-700/70">
                    {formatBytes(source.bytes)}
                  </span>
                )}
              </div>
            </div>

            {/* Video / Audio Player */}
            <div className="min-h-[240px] flex-1">
              <NativeMediaPlayer
                key={source.sourceId}
                source={source}
                busy={busy}
                mediaRef={playerRef}
              />
            </div>

            {/* Kap-Style Integrated Trim Scrubber */}
            <TrimScrubber source={source} player={playerRef} disabled={busy || exporting} />
          </div>

          {/* Right 1/3 Column: Unified Format & Compress Card */}
          <div className="flex w-full flex-col border-t border-slate-200/50 xl:w-1/3 xl:overflow-y-auto xl:border-t-0 xl:border-l dark:border-slate-700/50">
            <div className="p-4 pb-20 lg:p-5 lg:pb-20">
              <UnifiedFormatCard source={source} busy={busy} />
            </div>
          </div>
        </div>
      ) : busy && !dropTransitioning ? (
        <MediaWorkspaceSkeleton />
      ) : (
        <div className="relative flex flex-1 items-center justify-center p-6 pb-24">
          {/* Subtle atmospheric noise matching Home & Disclaimer screens */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-10 dark:opacity-20"
          >
            <div className="h-full w-full bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8ZGVmcz4KICAgIDxwYXR0ZXJuIGlkPSJub2lzZSIgd2lkdGg9IjQiIGhlaWdodD0iNCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgIDxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9IjAuMSIvPgogICAgPC9wYXR0ZXJuPgogIDwvZGVmcz4KICA8cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI25vaXNlKSIvPgo8L3N2Zz4K')] opacity-50" />
          </div>

          <div className="relative z-10 w-full max-w-md space-y-5">
            {hasExportStatus && <ExportStatus />}
            <FileDropPhysics
              ref={dropPhysicsRef}
              className="mx-auto"
              title={t("media.dropCardTitle")}
              dropLabel={t("media.dropLabel")}
              hint={t("media.dropSub")}
              buttonLabel={t("media.open")}
              busyLabel={t("media.opening")}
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
                    formatStoredError(latest.error, latest.errorCode, latest.errorFallback) ||
                      t("media.empty")
                  )
                }
                progress(100)
                revealTimerRef.current = setTimeout(
                  () => {
                    setDropTransitioning(false)
                    revealTimerRef.current = null
                  },
                  reduceMotion ? 40 : 560
                )
              }}
            />
          </div>
        </div>
      )}
    </main>
  )
}
