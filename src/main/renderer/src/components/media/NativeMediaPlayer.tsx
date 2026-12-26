import { Button } from "@/components/ui/button"
import { VideoPlayer, type VideoChapter } from "@/components/ui/video-player"
import { mediaApi } from "@/lib/api"
import { useT, type Key } from "@/lib/i18n"
import {
  audioStreams,
  displaySize,
  effectiveTrim,
  formatBytes,
  parseStreamFps,
  primaryVideo,
  sourceDuration
} from "@/lib/local-media-format"
import type { MediaPreview, MediaSource } from "@/lib/local-media-types"
import { useLocalExport } from "@/lib/stores/localExportStore"
import { localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { cn } from "@/lib/utils"
import { AlertCircle, Loader2, Music2, RotateCcw } from "lucide-react"
import { useEffect, useMemo, useRef, useState, type RefObject } from "react"

type Status =
  | "loading"
  | "ready"
  | "playing"
  | "seeking"
  | "ended"
  | "failed"
  | "expired"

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
  mediaRef,
  embedded = false
}: {
  source: MediaSource
  busy: boolean
  mediaRef?: RefObject<HTMLMediaElement | null>
  embedded?: boolean
}) {
  const t = useT()
  const element = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const trackPosition = useRef(false)
  const codecFailedRef = useRef(false)
  const wasInsideTrimRef = useRef(false)
  const [preview, setPreview] = useState<MediaPreview | null>(null)
  const [status, setStatus] = useState<Status>("loading")
  const [attempt, setAttempt] = useState(0)
  const [currentTime, setCurrentTime] = useState(
    () => useLocalMedia.getState().position || 0
  )
  const [mediaDuration, setMediaDuration] = useState(() =>
    sourceDuration(source)
  )
  const [intrinsicSize, setIntrinsicSize] = useState<{
    width: number
    height: number
  } | null>(null)
  const trim = useLocalExport((s) => s.trim)
  const trimRef = useRef(trim)
  trimRef.current = trim

  const video = primaryVideo(source)
  const tracks = audioStreams(source)
  const hasVideo = Boolean(video)
  const hasAudio = tracks.length > 0
  const isGif =
    preview?.mime === "image/gif" ||
    (video?.codec === "gif" && source.formatNames.includes("gif"))
  const Player = hasVideo ? "video" : "audio"
  const activeTrim = effectiveTrim(source, trim)

  const specsSubtitle = useMemo(() => {
    const parts: string[] = []
    const dims = displaySize(video)
    const fps = parseStreamFps(video)
    if (dims) {
      parts.push(
        `${dims.width}×${dims.height}${fps ? ` · ${Math.round(fps)}\u00A0fps` : ""}`
      )
    }
    const primaryCodec = video?.codec ?? tracks[0]?.codec
    if (primaryCodec) {
      parts.push(primaryCodec.toUpperCase())
    }
    if (source.bytes != null) {
      parts.push(formatBytes(source.bytes))
    }
    return parts.join(" · ")
  }, [source.bytes, tracks, video])

  const chapters = useMemo<VideoChapter[]>(() => {
    return (source.chapters ?? [])
      .filter(
        (ch): ch is { start: number; end: number | null; title: string } =>
          typeof ch.start === "number" &&
          Number.isFinite(ch.start) &&
          Boolean(ch.title?.trim())
      )
      .map((ch) => ({ start: ch.start, title: ch.title.trim() }))
  }, [source.chapters])

  const updateStatusSafe = (next: Status) => {
    if (codecFailedRef.current) return
    setStatus((prev) => (prev === "failed" || prev === "expired" ? prev : next))
  }

  useEffect(() => {
    setMediaDuration(sourceDuration(source))
    setCurrentTime(useLocalMedia.getState().position || 0)
    setIntrinsicSize(null)
  }, [source])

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
  const effectiveDuration =
    mediaDuration > 0 ? mediaDuration : sourceDuration(source)
  const probedDims = displaySize(video)
  const frameDims = intrinsicSize ?? probedDims
  const isPortraitVideo = Boolean(
    frameDims && frameDims.height > frameDims.width
  )
  const exactStageStyle =
    hasVideo && frameDims && !isPortraitVideo
      ? { aspectRatio: `${frameDims.width} / ${frameDims.height}` }
      : undefined

  const handlePlayingChange = (nextPlaying: boolean) => {
    const media = element.current
    if (!media || failed || busy) return
    if (nextPlaying) {
      const range = effectiveTrim(source, trimRef.current)
      if (
        media.ended ||
        (effectiveDuration > 0 && media.currentTime >= effectiveDuration - 0.05)
      ) {
        const restartAt = range.trimmed ? range.start : 0
        try {
          media.currentTime = restartAt
          setCurrentTime(restartAt)
        } catch {
          /* ignore unready seek */
        }
      }
      void media.play().catch(() => {})
    } else {
      media.pause()
    }
  }

  const handleSeek = (seconds: number) => {
    const media = element.current
    const clamped = Math.max(0, Math.min(effectiveDuration || 0, seconds))
    setCurrentTime(clamped)
    if (!media || failed) return
    try {
      media.currentTime = clamped
    } catch {
      /* ignore unready media seek */
    }
  }

  const handleVolumeChange = (nextVolume: number) => {
    const media = element.current
    if (!media) return
    const clamped = Math.max(0, Math.min(1, nextVolume))
    media.volume = clamped
    media.muted = clamped === 0
  }

  const statusOverlay = failed ? (
    <div
      aria-live="polite"
      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-neutral-950/90 px-6 text-center backdrop-blur-sm"
    >
      <div className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-cyan-400">
        <AlertCircle className="size-5" aria-hidden="true" />
      </div>
      <p
        role="alert"
        className="max-w-md text-pretty text-xs leading-relaxed text-slate-200"
      >
        {t(statusKeys[status])}
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 touch-manipulation rounded-lg border-white/15 bg-white/5 px-3 text-xs text-white transition-[transform,background-color] duration-150 ease-snappy hover:bg-white/15 hover:text-white active:scale-[0.97] motion-reduce:transition-none"
        onClick={() => setAttempt((n) => n + 1)}
      >
        <RotateCcw className="size-3.5" aria-hidden="true" />
        {t("media.retryPreview")}
      </Button>
    </div>
  ) : status === "loading" ? (
    <div
      aria-live="polite"
      className="pointer-events-none absolute left-4 top-4 z-30 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-xs text-white/85 backdrop-blur-md"
    >
      <Loader2
        className="size-3.5 shrink-0 animate-spin text-cyan-400 motion-reduce:animate-none"
        aria-hidden="true"
      />
      <p role="status">{t(statusKeys[status])}</p>
    </div>
  ) : (
    <p role="status" aria-live="polite" className="sr-only">
      {t(statusKeys[status])}
    </p>
  )

  if (isGif) {
    return (
      <section
        aria-label={t("media.preview")}
        style={exactStageStyle}
        className={cn(
          "relative flex w-full flex-col overflow-hidden bg-neutral-950 font-space-grotesk text-white",
          isPortraitVideo
            ? "h-[54vh] min-h-[260px]"
            : !exactStageStyle && "aspect-video min-h-[220px]",
          !embedded &&
            "rounded-2xl border border-slate-200/80 shadow-xl dark:border-slate-700/70"
        )}
      >
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2">
          <img
            src={preview?.url}
            alt={source.filename}
            width={video?.width ?? undefined}
            height={video?.height ?? undefined}
            aria-label={t("media.player")}
            className="h-full w-full object-contain"
            onLoad={() => updateStatusSafe("ready")}
            onError={() => {
              if (preview) {
                codecFailedRef.current = true
                setStatus(
                  Date.now() >= preview.expiresAt ? "expired" : "failed"
                )
              }
            }}
          />
        </div>
        {!failed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-5 pb-3.5 pt-8">
            {specsSubtitle && (
              <p className="truncate font-mono text-[11px] text-white/75">
                {specsSubtitle}
              </p>
            )}
            <p className="truncate text-sm font-medium text-white/95">
              {source.filename}
            </p>
          </div>
        )}
        {statusOverlay}
      </section>
    )
  }

  return (
    <VideoPlayer
      aria-label={t("media.preview")}
      allowFullscreen={hasVideo}
      chapters={chapters}
      controlsVisible={!failed}
      currentTime={currentTime}
      duration={effectiveDuration}
      onPlayingChange={handlePlayingChange}
      onSeek={handleSeek}
      onVolumeChange={handleVolumeChange}
      overlaySlot={statusOverlay}
      playing={status === "playing"}
      showVolume={hasAudio || !hasVideo}
      subtitle={specsSubtitle || undefined}
      title={source.filename}
      trimRange={
        activeTrim.trimmed
          ? { start: activeTrim.start, end: activeTrim.end }
          : null
      }
      style={exactStageStyle}
      className={cn(
        !hasVideo
          ? "aspect-auto h-52 min-h-[208px]"
          : isPortraitVideo
            ? "aspect-auto h-[54vh] min-h-[260px]"
            : undefined,
        !embedded &&
          "rounded-2xl border border-slate-200/80 shadow-xl dark:border-slate-700/70"
      )}
    >
      {!hasVideo && (
        <div className="pointer-events-none flex flex-col items-center justify-center gap-2.5 px-6 pb-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-cyan-400">
            <Music2 className="size-5" aria-hidden="true" />
          </div>
          <p className="font-mono text-xs text-white/65">
            {t("media.audioPreview")}
          </p>
        </div>
      )}

      <Player
        ref={(node: (HTMLVideoElement & HTMLAudioElement) | null) => {
          element.current = node
          if (mediaRef) mediaRef.current = node
        }}
        src={preview?.url}
        playsInline
        disablePictureInPicture
        preload="metadata"
        aria-label={t("media.player")}
        className={
          hasVideo ? "h-full w-full object-contain" : "sr-only"
        }
        onLoadedMetadata={(event) => {
          const media = event.currentTarget
          if (hasVideo) {
            const vw = (media as HTMLVideoElement).videoWidth
            const vh = (media as HTMLVideoElement).videoHeight
            if (!vw) {
              codecFailedRef.current = true
              media.pause()
              setStatus("failed")
              return
            }
            if (vh > 0) {
              setIntrinsicSize({ width: vw, height: vh })
            }
          }
          if (Number.isFinite(media.duration) && media.duration > 0) {
            setMediaDuration(media.duration)
          }
          const position = useLocalMedia.getState().position
          if (
            position > 0 &&
            Number.isFinite(media.duration) &&
            position < media.duration
          ) {
            media.currentTime = position
            setCurrentTime(position)
          } else {
            setCurrentTime(media.currentTime || 0)
          }
          trackPosition.current = true
        }}
        onDurationChange={(event) => {
          const nextDur = event.currentTarget.duration
          if (Number.isFinite(nextDur) && nextDur > 0) {
            setMediaDuration(nextDur)
          }
        }}
        onCanPlay={() => {
          if (preview) updateStatusSafe("ready")
        }}
        onPlay={() => updateStatusSafe("playing")}
        onPlaying={() => updateStatusSafe("playing")}
        onPause={(event) => {
          if (preview) {
            if (!event.currentTarget.ended) {
              useLocalExport.setState({ loopPlayback: false })
            }
            updateStatusSafe(event.currentTarget.ended ? "ended" : "ready")
          }
        }}
        onWaiting={() => updateStatusSafe("loading")}
        onSeeking={(event) => {
          const media = event.currentTarget
          setCurrentTime(media.currentTime)
          const range = effectiveTrim(source, trimRef.current)
          if (
            media.currentTime < range.start - 0.05 ||
            media.currentTime > range.end + 0.05
          ) {
            wasInsideTrimRef.current = false
            useLocalExport.setState({ loopPlayback: false })
          }
          updateStatusSafe("seeking")
        }}
        onSeeked={(event) => {
          setCurrentTime(event.currentTarget.currentTime)
          updateStatusSafe(event.currentTarget.paused ? "ready" : "playing")
        }}
        onTimeUpdate={(event) => {
          if (codecFailedRef.current) return
          const media = event.currentTarget
          setCurrentTime(media.currentTime)
          if (trackPosition.current) {
            localMediaActions.rememberPosition(
              source.sourceId,
              media.currentTime
            )
          }
          const range = effectiveTrim(source, trimRef.current)
          const looping = useLocalExport.getState().loopPlayback
          if (!media.paused && !media.seeking) {
            if (
              media.currentTime >= range.start - 0.05 &&
              media.currentTime < range.end - 0.02
            ) {
              wasInsideTrimRef.current = true
            }
            if ((range.trimmed && wasInsideTrimRef.current) || looping) {
              if (media.currentTime >= range.end - 0.02) {
                media.currentTime = range.start
                setCurrentTime(range.start)
              } else if (looping && media.currentTime < range.start - 0.15) {
                media.currentTime = range.start
                setCurrentTime(range.start)
              }
            }
          }
        }}
        onEnded={(event) => {
          if (codecFailedRef.current) return
          const media = event.currentTarget
          const range = effectiveTrim(source, trimRef.current)
          const shouldLoop =
            useLocalExport.getState().loopPlayback ||
            (range.trimmed && wasInsideTrimRef.current)
          if (shouldLoop) {
            media.currentTime = range.start
            setCurrentTime(range.start)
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
    </VideoPlayer>
  )
}
