import { Button } from "@/components/ui/button"
import {
  ProgressBar,
  ProgressBarLabel,
  ProgressBarMeta,
  ProgressBarTrack,
  ProgressBarValue
} from "@/components/ui/progress-bar"
import { mediaApi } from "@/lib/api"
import { useT, type Key } from "@/lib/i18n"
import { en } from "@/lib/i18n/en"
import { formatBytes } from "@/lib/local-media-format"
import type { LocalExportJob } from "@/lib/local-media-types"
import {
  acceptExport,
  hasVisibleExportStatus,
  localExportActions,
  useLocalExport,
  visibleExportJob
} from "@/lib/stores/localExportStore"
import { formatStoredError } from "@/lib/stores/localMediaStore"
import { CheckCircle2, FolderOpen, GripVertical, X } from "lucide-react"
import { useEffect } from "react"
import { Link, useLocation } from "react-router-dom"

const labels: Record<LocalExportJob["state"], Key> = {
  reserved: "media.exportReserved",
  running: "media.exportRunning",
  validating: "media.exportValidating",
  publishing: "media.exportPublishing",
  stopping: "media.exportStopping",
  completed: "media.exportCompleted",
  cancelled: "media.exportCancelled",
  failed: "media.exportFailed",
  interrupted: "media.exportInterrupted"
}

export function ExportStatus({ sourceId = null }: { sourceId?: string | null } = {}) {
  const t = useT()
  const snapshot = useLocalExport((s) => s.snapshot)
  const pending = useLocalExport((s) => s.pending)
  const error = useLocalExport((s) => s.error)
  const errorCode = useLocalExport((s) => s.errorCode)
  const errorFallback = useLocalExport((s) => s.errorFallback)
  const dismissRecovery = useLocalExport((s) => s.dismissRecovery)
  const job = useLocalExport((s) => visibleExportJob(s, sourceId))
  const recoveryCode = !dismissRecovery ? snapshot.recoveryError : null
  const code = recoveryCode || job?.error
  const localizedError = formatStoredError(error, errorCode, errorFallback)

  const isRunning = Boolean(
    job && ["reserved", "running", "validating", "publishing", "stopping"].includes(job.state)
  )

  const savingsText = (() => {
    if (!job || job.state !== "completed" || !job.outputBytes) return null
    const comparableVideoExport =
      !job.trimmed && (!job.operation || job.operation === "compress" || job.operation === "convert")
    if (comparableVideoExport && job.sourceBytes && job.sourceBytes > job.outputBytes) {
      const pct = Math.round(((job.sourceBytes - job.outputBytes) / job.sourceBytes) * 100)
      if (pct >= 2) {
        return t("media.sizeSaved", {
          before: formatBytes(job.sourceBytes),
          after: formatBytes(job.outputBytes),
          percent: pct
        })
      }
    }
    return t("media.sizeResult", { after: formatBytes(job.outputBytes) })
  })()

  return (
    <div className="min-w-0 space-y-2.5 empty:hidden" aria-label={t("media.exportStatus")} aria-live="polite">
      {job && (
        <div className="rounded-xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-700/60 dark:bg-slate-900/50">
          {isRunning ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p
                  role="status"
                  title={job.outputName ?? undefined}
                  className="min-w-0 truncate font-mono text-xs text-slate-700 dark:text-slate-200"
                >
                  {t(labels[job.state])}
                  {job.outputName ? ` · ${job.outputName}` : ""}
                </p>
                <button
                  type="button"
                  disabled={pending || job.state === "stopping" || job.state === "publishing"}
                  onClick={() => void localExportActions.cancel(job.jobId)}
                  className="flex shrink-0 touch-manipulation items-center gap-1 rounded-lg border border-slate-200/80 px-2 py-0.5 font-mono text-[11px] text-slate-600 transition-[transform,border-color,color] duration-150 ease-snappy hover:border-red-300 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 active:scale-[0.97] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-red-500/40 dark:hover:text-red-400"
                >
                  <X className="size-3" aria-hidden="true" />
                  {t("media.cancelExport")}
                </button>
              </div>
              <ProgressBar value={job.progress} isIndeterminate={job.state === "reserved"}>
                <ProgressBarLabel className="sr-only">{t("media.exportProgress")}</ProgressBarLabel>
                <ProgressBarTrack />
                <div className="flex items-baseline justify-between gap-2">
                  <ProgressBarMeta className="truncate tabular-nums">
                    {job.etaSeconds ? t("media.etaRemaining", { seconds: job.etaSeconds }) : ""}
                  </ProgressBarMeta>
                  <ProgressBarValue />
                </div>
              </ProgressBar>
            </div>
          ) : job.state === "completed" ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p
                  role="status"
                  title={job.outputName ?? undefined}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                >
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {t("media.exportCompleted")}
                    {job.outputName ? ` · ${job.outputName}` : ""}
                  </span>
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  {savingsText && (
                    <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-300">
                      {savingsText}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={t("media.dismissStatus")}
                    title={t("media.dismissStatus")}
                    onClick={() => localExportActions.dismissStatus()}
                    className="touch-manipulation rounded-md p-0.5 text-slate-400 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Kap-style native OS file drag-out chip */}
                <div
                  draggable
                  onDragStart={(event) => {
                    event.preventDefault()
                    localExportActions.drag(job.jobId)
                  }}
                  title={t("media.dragToApp")}
                  className="flex min-w-0 flex-1 select-none cursor-grab items-center gap-1.5 rounded-lg border border-dashed border-cyan-500/50 bg-cyan-500/5 px-2.5 py-1.5 font-mono text-[11px] text-cyan-800 transition-colors duration-150 hover:border-cyan-500 hover:bg-cyan-500/10 active:cursor-grabbing dark:border-cyan-400/40 dark:text-cyan-200"
                >
                  <GripVertical className="size-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <span title={job.outputName ?? undefined} className="truncate">
                    {job.outputName || t("media.dragToApp")}
                  </span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 touch-manipulation gap-1.5 rounded-lg font-mono text-xs transition-[transform,border-color,background-color] duration-150 ease-snappy active:scale-[0.97] motion-reduce:transition-none"
                  onClick={() => void localExportActions.reveal(job.jobId)}
                >
                  <FolderOpen className="size-3.5" aria-hidden="true" />
                  {t("media.revealOutput")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p
                role="status"
                title={job.outputName ?? undefined}
                className="min-w-0 truncate font-mono text-xs text-slate-600 dark:text-slate-300"
              >
                {t(labels[job.state])}
                {job.outputName ? ` · ${job.outputName}` : ""}
              </p>
              <button
                type="button"
                aria-label={t("media.dismissStatus")}
                title={t("media.dismissStatus")}
                onClick={() => localExportActions.dismissStatus()}
                className="shrink-0 touch-manipulation rounded-md p-0.5 text-slate-400 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {(localizedError || code) && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-300/60 bg-red-50/80 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300">
          <p role="alert" className="min-w-0 flex-1 break-words">
            {localizedError ||
              t(
                Object.hasOwn(en, `media.error.${code}`)
                  ? (`media.error.${code}` as Key)
                  : "media.exportFailureHelp"
              )}
          </p>
          {!isRunning && (
            <button
              type="button"
              aria-label={t("media.dismissStatus")}
              title={t("media.dismissStatus")}
              onClick={() => localExportActions.dismissStatus()}
              className="shrink-0 touch-manipulation rounded-md p-0.5 text-red-500/70 transition-colors duration-150 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:hover:text-red-200"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// Persistent subscription outside routes so running exports remain visible when navigating back to downloader.
export function LocalExportEvents() {
  const t = useT()
  const location = useLocation()
  const hasStatus = useLocalExport((s) => hasVisibleExportStatus(s))

  useEffect(() => {
    let alive = true
    const unsubscribe = mediaApi.onExportUpdated(acceptExport)
    void mediaApi
      .exportState()
      .then((state) => {
        if (alive && state) acceptExport(state)
      })
      .catch(() => {})
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  if (!hasStatus || location.pathname === "/media") return null

  return (
    <aside className="fixed bottom-4 left-4 z-30 w-80 max-w-[calc(100vw-2rem)] space-y-2 rounded-2xl border-2 border-slate-300/60 bg-white/90 p-3 shadow-xl backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-900/90">
      <ExportStatus />
      <Button size="sm" variant="ghost" className="h-7 w-full font-mono text-xs" asChild>
        <Link to="/media">{t("media.return")}</Link>
      </Button>
    </aside>
  )
}
