import { Button } from "@/components/ui/button"
import { mediaApi } from "@/lib/api"
import { useT, type Key } from "@/lib/i18n"
import { effectiveTrim, primaryVideo } from "@/lib/local-media-format"
import type { MediaPreview, MediaSource } from "@/lib/local-media-types"
import { useLocalExport } from "@/lib/stores/localExportStore"
import { localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { Loader2, Music2, RotateCcw } from "lucide-react"
import { useEffect, useRef, useState, type RefObject } from "react"

type Status = "loading" | "ready" | "playing" | "seeking" | "ended" | "failed" | "expired"
const statusKeys: Record<Status, Key> = {
  loading: "media.loading",
  ready: "media.ready",
  playing: "media.playing",
  seeking: "media.seeking",
  ended: "media.ended",
  failed: "media.previewUnavailable",
  expired: "media.expired"
}

export function NativeMediaPlayer({
  source,
  busy,
  mediaRef
}: {
  source: MediaSource
  busy: boolean
  mediaRef?: RefObject<HTMLMediaElement | null>
}) {
  const t = useT()
  const element = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const trackPosition = useRef(false)
  const codecFailedRef = useRef(false)
  const wasInsideTrimRef = useRef(false)
  const [preview, setPreview] = useState<MediaPreview | null>(null)
  const [status, setStatus] = useState<Status>("loading")
  const [attempt, setAttempt] = useState(0)
  const trim = useLocalExport((s) => s.trim)
  const trimRef = useRef(trim)
  trimRef.current = trim

  const video = primaryVideo(source)
  const hasVideo = Boolean(video)
  const isGif = preview?.mime === "image/gif" || (video?.codec === "gif" && source.formatNames.includes("gif"))
  const Player = hasVideo ? "video" : "audio"

  const updateStatusSafe = (next: Status) => {
    if (codecFailedRef.current) return
    setStatus((prev) => (prev === "failed" || prev === "expired" ? prev : next))
  }

  useEffect(() => {
    let alive = true
    let grant: MediaPreview | null = null
    let expiry: ReturnType<typeof setTimeout>
    const media = element.current
    codecFailedRef.current = false
    wasInsideTrimRef.current = false
    setPreview(null)
    setStatus("loading")
    const reset = () => {
      const wasTracking = trackPosition.current
      trackPosition.current = false
      if (!media) return
      if (wasTracking && media.readyState > 0) {
        localMediaActions.rememberPosition(source.sourceId, media.currentTime)
      }
      media.pause()
      media.removeAttribute("src")
      media.load()
    }
    void mediaApi
      .preview(source.sourceId)
      .then((result) => {
        if (!result) return
        grant = result
        if (!alive) {
          void mediaApi.releasePreview(result.previewId).catch(() => {})
          return
        }
        setPreview(result)
        expiry = setTimeout(() => {
          codecFailedRef.current = true
          reset()
          setPreview(null)
          setStatus("expired")
          void mediaApi.releasePreview(result.previewId).catch(() => {})
        }, Math.max(0, result.expiresAt - Date.now()))
      })
      .catch(() => {
        if (alive) {
          codecFailedRef.current = true
          setStatus("failed")
        }
      })
    return () => {
      alive = false
      clearTimeout(expiry)
      reset()
      if (grant) void mediaApi.releasePreview(grant.previewId).catch(() => {})
    }
  }, [source.sourceId, attempt])

  useEffect(() => {
    if (busy) element.current?.pause()
  }, [busy])

  const failed = status === "failed" || status === "expired"

  return (
    <section
      aria-label={t("media.preview")}
      className="flex h-full min-h-[240px] flex-col overflow-hidden rounded-2xl border-2 border-slate-300/50 bg-slate-950 shadow-xl dark:border-slate-700/50"
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-950">
        {!hasVideo && (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 px-6 pb-14 text-center text-sm text-slate-300">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 text-cyan-400">
              <Music2 className="size-6" aria-hidden="true" />
            </div>
            <p className="font-mono text-xs text-slate-300">{t("media.audioPreview")}</p>
          </div>
        )}
        {isGif ? (
          <img
            src={preview?.url}
            alt={source.filename}
            width={video?.width ?? undefined}
            height={video?.height ?? undefined}
            aria-label={t("media.player")}
            className="h-full max-h-[54vh] min-h-0 w-full object-contain"
            onLoad={() => updateStatusSafe("ready")}
            onError={() => {
              if (preview) {
                codecFailedRef.current = true
                setStatus(Date.now() >= preview.expiresAt ? "expired" : "failed")
              }
            }}
          />
        ) : (
          <Player
            ref={(node: (HTMLVideoElement & HTMLAudioElement) | null) => {
              element.current = node
              if (mediaRef) mediaRef.current = node
            }}
            src={preview?.url}
            controls
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            preload="metadata"
            aria-label={t("media.player")}
            className={
              hasVideo
                ? "h-full max-h-[54vh] min-h-0 w-full object-contain"
                : "absolute inset-x-4 bottom-3 w-[calc(100%-2rem)]"
            }
            onLoadedMetadata={(event) => {
              const media = event.currentTarget
              if (hasVideo && !(media as HTMLVideoElement).videoWidth) {
                codecFailedRef.current = true
                media.pause()
                setStatus("failed")
                return
              }
              const position = useLocalMedia.getState().position
              if (position > 0 && Number.isFinite(media.duration) && position < media.duration) {
                media.currentTime = position
              }
              trackPosition.current = true
            }}
            onCanPlay={() => {
              if (preview) updateStatusSafe("ready")
            }}
            onPlaying={() => updateStatusSafe("playing")}
            onPause={(event) => {
              if (preview) {
                if (!event.currentTarget.ended) useLocalExport.setState({ loopPlayback: false })
                updateStatusSafe(event.currentTarget.ended ? "ended" : "ready")
              }
            }}
            onWaiting={() => updateStatusSafe("loading")}
            onSeeking={(event) => {
              const media = event.currentTarget
              const activeTrim = effectiveTrim(source, trimRef.current)
              if (media.currentTime < activeTrim.start - 0.05 || media.currentTime > activeTrim.end + 0.05) {
                wasInsideTrimRef.current = false
                useLocalExport.setState({ loopPlayback: false })
              }
              updateStatusSafe("seeking")
            }}
            onSeeked={(event) => {
              updateStatusSafe(event.currentTarget.paused ? "ready" : "playing")
            }}
            onTimeUpdate={(event) => {
              if (codecFailedRef.current) return
              const media = event.currentTarget
              if (trackPosition.current) {
                localMediaActions.rememberPosition(source.sourceId, media.currentTime)
              }
              const activeTrim = effectiveTrim(source, trimRef.current)
              const looping = useLocalExport.getState().loopPlayback
              if (!media.paused && !media.seeking) {
                if (media.currentTime >= activeTrim.start - 0.05 && media.currentTime < activeTrim.end - 0.02) {
                  wasInsideTrimRef.current = true
                }
                if ((activeTrim.trimmed && wasInsideTrimRef.current) || looping) {
                  if (media.currentTime >= activeTrim.end - 0.02) {
                    media.currentTime = activeTrim.start
                  } else if (looping && media.currentTime < activeTrim.start - 0.15) {
                    media.currentTime = activeTrim.start
                  }
                }
              }
            }}
            onEnded={(event) => {
              if (codecFailedRef.current) return
              const media = event.currentTarget
              const activeTrim = effectiveTrim(source, trimRef.current)
              const shouldLoop =
                useLocalExport.getState().loopPlayback ||
                (activeTrim.trimmed && wasInsideTrimRef.current)
              if (shouldLoop) {
                media.currentTime = activeTrim.start
                void media.play().catch(() => {
                  updateStatusSafe("ended")
                })
                return
              }
              updateStatusSafe("ended")
            }}
            onError={() => {
              if (preview) {
                codecFailedRef.current = true
                setStatus(Date.now() >= preview.expiresAt ? "expired" : "failed")
              }
            }}
          />
        )}
      </div>
      {failed || status === "loading" ? (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-300"
        >
          <p role={failed ? "alert" : "status"} className="flex items-center gap-2 text-pretty">
            {status === "loading" && (
              <Loader2 className="size-3.5 shrink-0 animate-spin text-cyan-400 motion-reduce:animate-none" aria-hidden="true" />
            )}
            <span>{t(statusKeys[status])}</span>
          </p>
          {failed && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 touch-manipulation px-2 text-xs text-cyan-400 transition-[transform,background-color,color] duration-150 ease-snappy hover:bg-slate-800 hover:text-cyan-300 active:scale-[0.97] motion-reduce:transition-none"
              onClick={() => setAttempt((n) => n + 1)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {t("media.retryPreview")}
            </Button>
          )}
        </div>
      ) : (
        <p role="status" aria-live="polite" className="sr-only">
          {t(statusKeys[status])}
        </p>
      )}
    </section>
  )
}
