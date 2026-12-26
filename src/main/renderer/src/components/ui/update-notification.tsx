import { track } from "@/lib/analytics"
import {
  systemApi,
  updaterApi,
  type UpdateDelivery,
  type UpdateInfo
} from "@/lib/api"
import { useT } from "@/lib/i18n"
import {
  updateActions,
  useUpdateStore
} from "@/lib/stores/updateStore"
import { cn } from "@/lib/utils"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowDownToLine,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  X
} from "lucide-react"
import React, { useEffect } from "react"
import { toast } from "sonner"

const FALLBACK_RELEASES_URL = "https://github.com/Cliply/Cliply/releases/latest"

interface UpdateNotificationProps {
  onUpdateAvailable?: (info: UpdateInfo) => void
  onUpdateDownloaded?: (info: UpdateInfo) => void
}

function normalizeVersion(version?: string): string | null {
  if (!version) return null
  const clean = version.trim().replace(/^v/i, "")
  return /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(clean)
    ? clean
    : null
}

function resolveDelivery(info: UpdateInfo | null): UpdateDelivery {
  if (info?.delivery) return info.delivery
  if (info?.requiresManualDownload) {
    return info.platform === "linux-deb" ? "manual_deb" : "manual_mac"
  }
  return "auto"
}

export const UpdateNotification: React.FC<UpdateNotificationProps> = ({
  onUpdateAvailable,
  onUpdateDownloaded
}) => {
  const t = useT()
  const reduceMotion = Boolean(useReducedMotion())
  const phase = useUpdateStore((s) => s.phase)
  const updateInfo = useUpdateStore((s) => s.updateInfo)
  const downloadProgress = useUpdateStore((s) => s.downloadProgress)
  const showProgressPill = useUpdateStore((s) => s.showProgressPill)
  const dismissedKey = useUpdateStore((s) => s.dismissedKey)

  useEffect(() => {
    let active = true

    if (typeof updaterApi.getState === "function") {
      void updaterApi.getState().then((snapshot) => {
        if (active && snapshot) {
          updateActions.hydrateFromSnapshot(snapshot)
        }
      })
    }

    const cleanups: (() => void)[] = []

    cleanups.push(
      updaterApi.events.onUpdateChecking(() => {
        toast.loading(t("update.checking"), { id: "update-check" })
      })
    )

    cleanups.push(
      updaterApi.events.onUpdateNotAvailable(() => {
        toast.dismiss("update-check")
        toast.success(t("update.upToDate"), {
          description: t("update.upToDateDesc"),
          duration: 3000
        })
      })
    )

    cleanups.push(
      updaterApi.events.onUpdateAvailable((info) => {
        toast.dismiss("update-check")

        const nextPhase = info.requiresManualDownload
          ? "manual_available"
          : info.autoDownloading
            ? "downloading"
            : "ready_to_download"

        useUpdateStore.setState((prev) => ({
          updateInfo: info,
          phase: nextPhase,
          // Background startup/periodic auto-downloads stay invisible until ready
          // to install; manual checks reveal the live progress pill immediately.
          showProgressPill: info.autoDownloading
            ? Boolean(info.manual) || prev.showProgressPill
            : false,
          dismissedKey: info.manual ? null : prev.dismissedKey
        }))

        onUpdateAvailable?.(info)
      })
    )

    cleanups.push(
      updaterApi.events.onDownloadProgress((progress) => {
        useUpdateStore.setState((prev) => ({
          downloadProgress: progress,
          phase:
            prev.phase === "ready_to_install" || prev.phase === "installing"
              ? prev.phase
              : "downloading"
        }))
      })
    )

    cleanups.push(
      updaterApi.events.onUpdateDownloaded((info) => {
        toast.dismiss("update-check")
        useUpdateStore.setState((prev) => ({
          updateInfo: { ...prev.updateInfo, ...info },
          downloadProgress: null,
          showProgressPill: false,
          dismissedKey: null,
          phase: "ready_to_install"
        }))
        onUpdateDownloaded?.(info)
      })
    )

    cleanups.push(
      updaterApi.events.onUpdateError((err) => {
        toast.dismiss("update-check")
        useUpdateStore.setState((prev) => ({
          showProgressPill: false,
          phase: prev.phase === "downloading" ? "idle" : prev.phase
        }))
        toast.error(t("update.error"), {
          description: err.message,
          duration: 5000
        })
      })
    )

    return () => {
      active = false
      cleanups.forEach((fn) => fn())
    }
  }, [onUpdateAvailable, onUpdateDownloaded, t])

  const delivery = resolveDelivery(updateInfo)
  const cleanVersion = normalizeVersion(updateInfo?.version)
  const displayVersion = cleanVersion ?? updateInfo?.version ?? ""
  const currentDismissKey = updateInfo
    ? `${phase}:${updateInfo.version}`
    : null

  const isVisible =
    Boolean(updateInfo) &&
    dismissedKey !== currentDismissKey &&
    (phase === "manual_available" ||
      phase === "ready_to_download" ||
      phase === "ready_to_install" ||
      phase === "installing" ||
      (phase === "downloading" && showProgressPill))

  const trackAction = (
    action: "install_now" | "manual_download" | "release_notes" | "dismiss"
  ) => {
    track("app_update_action", {
      update_action: action,
      update_delivery: delivery,
      to_version: cleanVersion
    })
  }

  const handleDismiss = () => {
    if (phase === "downloading") {
      useUpdateStore.setState({ showProgressPill: false })
      return
    }
    trackAction("dismiss")
    if (currentDismissKey) {
      useUpdateStore.setState({ dismissedKey: currentDismissKey })
    }
  }

  const handleManualAssetDownload = () => {
    trackAction("manual_download")
    const targetUrl =
      updateInfo?.downloadUrl ||
      updateInfo?.releasePageUrl ||
      FALLBACK_RELEASES_URL
    void systemApi.openExternal(targetUrl)
  }

  const handleOpenReleaseNotes = () => {
    trackAction("release_notes")
    const notesUrl = updateInfo?.releasePageUrl || FALLBACK_RELEASES_URL
    void systemApi.openExternal(notesUrl)
  }

  const handleStartInAppDownload = async () => {
    try {
      useUpdateStore.setState({
        phase: "downloading",
        showProgressPill: true
      })
      await updaterApi.downloadUpdate()
    } catch (err) {
      useUpdateStore.setState({
        phase: "ready_to_download",
        showProgressPill: false
      })
      toast.error(t("update.downloadFailed"), {
        description:
          err instanceof Error ? err.message : t("update.checkConnection")
      })
    }
  }

  const handleInstallNow = async () => {
    try {
      trackAction("install_now")
      useUpdateStore.setState({ phase: "installing" })
      await updaterApi.installUpdate()
    } catch (err) {
      useUpdateStore.setState({ phase: "ready_to_install" })
      toast.error(t("update.installFailed"), {
        description:
          err instanceof Error ? err.message : t("update.installFailedDesc"),
        duration: 6000
      })
    }
  }

  const isDeb = delivery === "manual_deb" || updateInfo?.platform === "linux-deb"
  const percent = Math.max(
    0,
    Math.min(100, Math.round(downloadProgress?.percent ?? 0))
  )

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          key={
            phase === "ready_to_install" || phase === "installing"
              ? "ready"
              : "available"
          }
          role="status"
          aria-live="polite"
          initial={
            reduceMotion
              ? { opacity: 0 }
              : { opacity: 0, y: 12, scale: 0.97 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            reduceMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  y: 8,
                  scale: 0.98,
                  transition: { duration: 0.14 }
                }
          }
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className={cn(
            "fixed bottom-5 right-5 z-40 w-[min(22rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border p-3.5 font-space-grotesk backdrop-blur-xl",
            "border-slate-300/75 bg-white/92 text-slate-900 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.22)]",
            "dark:border-slate-700/75 dark:bg-slate-900/92 dark:text-slate-50 dark:shadow-[0_24px_60px_-15px_rgba(2,6,23,0.68)]"
          )}
        >
          {/* Header row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-cyan-500/12 text-cyan-600 dark:bg-cyan-400/15 dark:text-cyan-300">
                {phase === "downloading" || phase === "installing" ? (
                  <Loader2
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : phase === "ready_to_install" ? (
                  <Sparkles className="size-3.5" aria-hidden="true" />
                ) : (
                  <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                )}
              </span>

              <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                {phase === "downloading"
                  ? t("update.cardDownloading")
                  : phase === "installing"
                    ? t("update.installing")
                    : phase === "ready_to_install"
                      ? t("update.cardReady")
                      : t("update.available")}
              </span>

              {displayVersion && (
                <span className="shrink-0 rounded-full bg-slate-200/75 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {t("update.version", { version: displayVersion })}
                </span>
              )}
            </div>

            {phase !== "installing" && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label={t("update.dismiss")}
                className="grid size-6 shrink-0 touch-manipulation place-items-center rounded-full text-slate-400 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-95 motion-reduce:transition-none dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Downloading body */}
          {phase === "downloading" && (
            <div className="mt-2.5 space-y-2">
              <div
                role="progressbar"
                aria-label={t("update.cardDownloading")}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
              >
                <div
                  className="h-full rounded-full bg-cyan-500 transition-[width] duration-200 ease-out motion-reduce:transition-none"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                <span>{t("update.progress", { percent })}</span>
                {downloadProgress?.bytesPerSecond ? (
                  <span>
                    {Math.round(downloadProgress.bytesPerSecond / 1024)} KB/s
                  </span>
                ) : null}
              </div>
            </div>
          )}

          {/* Manual download body (macOS .dmg & Linux .deb) */}
          {phase === "manual_available" && (
            <div className="mt-2 space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isDeb ? t("update.debManualDesc") : t("update.macManualDesc")}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualAssetDownload}
                  className="inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-snappy hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none"
                >
                  <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                  <span>
                    {isDeb ? t("update.downloadDeb") : t("update.downloadDmg")}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenReleaseNotes}
                  className="inline-flex h-8 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-300/70 bg-slate-100/80 px-2.5 text-xs font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-slate-200/80 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none dark:border-slate-700/70 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white"
                >
                  <span>{t("update.releaseNotes")}</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Fallback manual start in-app download */}
          {phase === "ready_to_download" && (
            <div className="mt-2 space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {t("update.newVersion")}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleStartInAppDownload()}
                  className="inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-snappy hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none"
                >
                  <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                  <span>{t("update.downloadUpdate")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="inline-flex h-8 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-slate-300/70 bg-slate-100/80 px-3 text-xs font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-slate-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none dark:border-slate-700/70 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700/80"
                >
                  {t("update.later")}
                </button>
              </div>
            </div>
          )}

          {/* Ready to install / installing body (Windows, Linux AppImage & signed macOS) */}
          {(phase === "ready_to_install" || phase === "installing") && (
            <div className="mt-2 space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {phase === "installing"
                  ? t("update.installingDesc")
                  : t("update.downloadedDesc")}
              </p>
              {phase === "ready_to_install" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleInstallNow()}
                    className="inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-snappy hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    <span>{t("update.installRestart")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="inline-flex h-8 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-slate-300/70 bg-slate-100/80 px-3 text-xs font-medium text-slate-700 transition-[background-color,color,transform] duration-150 ease-snappy hover:bg-slate-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none dark:border-slate-700/70 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700/80"
                  >
                    {t("update.later")}
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  )
}

export default UpdateNotification
