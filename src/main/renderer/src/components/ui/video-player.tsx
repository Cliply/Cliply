"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX
} from "lucide-react"
import { cn } from "@/lib/utils"

export interface VideoChapter {
  start: number
  title: string
}

export interface VideoPlayerProps
  extends Omit<React.ComponentProps<"section">, "title" | "onVolumeChange"> {
  allowFullscreen?: boolean
  chapters?: VideoChapter[]
  children?: React.ReactNode
  controlsVisible?: boolean
  currentTime: number
  duration: number
  onPlayingChange?: (playing: boolean) => void
  onSeek?: (seconds: number) => void
  onVolumeChange?: (volume: number) => void
  overlaySlot?: React.ReactNode
  playing?: boolean
  poster?: React.ReactNode
  showVolume?: boolean
  subtitle?: string
  title?: React.ReactNode
  trimRange?: { start: number; end: number } | null
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00"
  const whole = Math.floor(seconds)
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = (whole % 60).toString().padStart(2, "0")
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs}`
  }
  return `${minutes}:${secs}`
}

const controlSurface = "bg-black/45 backdrop-blur-md"

const control =
  "flex shrink-0 touch-manipulation items-center justify-center rounded-md transition-[background-color,transform] duration-150 ease-snappy hover:bg-black/65 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"

const slider =
  "block cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white"

export function VideoPlayer({
  allowFullscreen = true,
  chapters = [],
  children,
  className,
  controlsVisible = true,
  currentTime,
  duration,
  onPlayingChange,
  onSeek,
  onVolumeChange,
  overlaySlot,
  playing = false,
  poster,
  showVolume = true,
  subtitle,
  title,
  trimRange = null,
  ...props
}: VideoPlayerProps) {
  const reduce = useReducedMotion()
  const playerRef = React.useRef<HTMLElement>(null)
  const lastVolumeRef = React.useRef(1)
  const prevPlayingRef = React.useRef(playing)
  const [pulseKey, setPulseKey] = React.useState(0)
  const [volume, setVolume] = React.useState(1)
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [fullscreenError, setFullscreenError] = React.useState("")
  const [idle, setIdle] = React.useState(false)
  const [seekFlash, setSeekFlash] = React.useState<{
    id: number
    label: string
  } | null>(null)
  const [hover, setHover] = React.useState<{
    left: number
    time: number
  } | null>(null)
  const idleTimer = React.useRef(0)

  const safeDuration = Math.max(0, Number.isFinite(duration) ? duration : 0)
  const time = Math.max(
    0,
    Math.min(Number.isFinite(currentTime) ? currentTime : 0, safeDuration)
  )
  const progress = safeDuration > 0 ? (time / safeDuration) * 100 : 0
  const sortedChapters = React.useMemo(
    () => [...chapters].sort((a, b) => a.start - b.start),
    [chapters]
  )
  const chapterAt = React.useCallback(
    (seconds: number) =>
      sortedChapters.filter((chapter) => chapter.start <= seconds).at(-1),
    [sortedChapters]
  )
  const currentChapter = chapterAt(time)

  function changeVolume(value: number) {
    const clamped = Math.max(0, Math.min(1, value))
    if (clamped > 0) lastVolumeRef.current = clamped
    setVolume(clamped)
    onVolumeChange?.(clamped)
  }

  const wake = React.useCallback(
    (timeoutMs = 2200) => {
      setIdle(false)
      window.clearTimeout(idleTimer.current)
      if (playing) {
        idleTimer.current = window.setTimeout(() => setIdle(true), timeoutMs)
      }
    },
    [playing]
  )

  React.useEffect(() => {
    if (prevPlayingRef.current !== playing) {
      prevPlayingRef.current = playing
      setPulseKey((k) => k + 1)
    }
  }, [playing])

  React.useEffect(() => {
    if (playing) {
      wake(2200)
    } else {
      window.clearTimeout(idleTimer.current)
      setIdle(false)
    }
    return () => window.clearTimeout(idleTimer.current)
  }, [playing, wake])

  React.useEffect(() => {
    if (!seekFlash) return
    const timer = window.setTimeout(() => setSeekFlash(null), 700)
    return () => window.clearTimeout(timer)
  }, [seekFlash])

  React.useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === playerRef.current)
    }
    document.addEventListener("fullscreenchange", onFullscreenChange)
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange)
  }, [])

  function seekBy(seconds: number) {
    if (safeDuration <= 0) return
    onSeek?.(Math.max(0, Math.min(safeDuration, time + seconds)))
    setSeekFlash({
      id: Date.now(),
      label: seconds > 0 ? `+${seconds}s` : `${seconds}s`
    })
    wake()
  }

  const hidden = playing && idle

  async function toggleFullscreen() {
    if (!allowFullscreen) return
    try {
      if (document.fullscreenElement === playerRef.current) {
        await document.exitFullscreen()
      } else {
        await playerRef.current?.requestFullscreen()
      }
      setFullscreenError("")
    } catch {
      setFullscreenError("Fullscreen is unavailable in this window.")
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (!controlsVisible) return
    if (
      (event.target as HTMLElement).closest('input[aria-label="Volume"]')
    ) {
      return
    }
    const key = event.key.toLowerCase()
    const actions: Record<string, () => void> = {
      " ": () => onPlayingChange?.(!playing),
      k: () => onPlayingChange?.(!playing),
      arrowleft: () => seekBy(-10),
      j: () => seekBy(-10),
      arrowright: () => seekBy(10),
      l: () => seekBy(10),
      ...(showVolume
        ? {
            m: () =>
              changeVolume(volume === 0 ? lastVolumeRef.current || 0.7 : 0)
          }
        : {}),
      ...(allowFullscreen ? { f: () => void toggleFullscreen() } : {})
    }
    if (!actions[key] || event.metaKey || event.ctrlKey || event.altKey) return
    if (
      (event.target as HTMLElement).tagName === "BUTTON" &&
      (key === " " || key === "enter")
    ) {
      return
    }
    event.preventDefault()
    actions[key]()
    wake()
  }

  const trimHighlight =
    trimRange &&
    safeDuration > 0 &&
    (trimRange.start > 0.05 || trimRange.end < safeDuration - 0.05)
      ? {
          left: `${Math.max(0, Math.min(100, (trimRange.start / safeDuration) * 100))}%`,
          width: `${Math.max(
            0,
            Math.min(
              100,
              ((trimRange.end - trimRange.start) / safeDuration) * 100
            )
          )}%`
        }
      : null

  return (
    <section
      ref={playerRef}
        data-slot="video-player"
        data-idle={hidden ? "true" : undefined}
        onFocus={() => wake()}
        onKeyDown={onKeyDown}
        onPointerMove={() => wake()}
        onPointerLeave={() => {
          setHover(null)
          if (playing) wake(450)
        }}
        aria-keyshortcuts="Space K J L ArrowLeft ArrowRight M F"
        aria-label="Video player"
        tabIndex={0}
        className={cn(
          "group/player relative isolate w-full overflow-hidden bg-neutral-950 font-space-grotesk text-sm font-medium tracking-[-0.01em] text-white outline-none focus-visible:ring-2 focus-visible:ring-cyan-500",
          !props.style?.aspectRatio && "aspect-video min-h-[200px]",
          hidden && "cursor-none",
          className
        )}
        {...props}
      >
        {/* Video / Audio stage */}
        <div
          onClick={() => {
            if (!controlsVisible) return
            onPlayingChange?.(!playing)
            wake()
          }}
          onDoubleClick={() => {
            if (!controlsVisible || !allowFullscreen) return
            void toggleFullscreen()
          }}
          className="absolute inset-0 z-0 flex items-center justify-center bg-neutral-950"
        >
          {children ?? poster}
        </div>

        {controlsVisible && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/75 via-black/10 to-black/30 transition-opacity duration-300 ease-snappy",
              hidden && "opacity-0"
            )}
          />
        )}

        {controlsVisible && (
          <>
            {/* Top controls: Fullscreen (left) + Volume pill (right) */}
            <div
              className={cn(
                "pointer-events-none absolute inset-x-4 top-4 z-20 flex items-center justify-between gap-3 transition-[opacity,transform] duration-300 ease-snappy motion-reduce:transition-none sm:inset-x-5 sm:top-4",
                hidden && "-translate-y-2 opacity-0"
              )}
            >
              <div>
                {allowFullscreen && (
                  <button
                    aria-label="Toggle fullscreen"
                    className={cn(
                      controlSurface,
                      control,
                      "pointer-events-auto size-8",
                      hidden && "pointer-events-none"
                    )}
                    onClick={() => void toggleFullscreen()}
                    type="button"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="size-4" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="size-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              {showVolume && (
                <div
                  className={cn(
                    controlSurface,
                    "pointer-events-auto flex h-8 items-center gap-2 rounded-md px-2.5",
                    hidden && "pointer-events-none"
                  )}
                >
                  <input
                    aria-label="Volume"
                    className={cn(slider, "h-1 w-16")}
                    max={1}
                    min={0}
                    onChange={(event) =>
                      changeVolume(Number(event.target.value))
                    }
                    step={0.01}
                    style={{
                      background: `linear-gradient(to right, white ${volume * 100}%, rgba(255,255,255,0.25) ${volume * 100}%)`
                    }}
                    type="range"
                    value={volume}
                  />
                  <button
                    aria-label={volume === 0 ? "Unmute" : "Mute"}
                    className={cn(control, "size-6")}
                    onClick={() =>
                      changeVolume(
                        volume === 0 ? lastVolumeRef.current || 0.7 : 0
                      )
                    }
                    type="button"
                  >
                    <span className="grid place-items-center">
                      <Volume2
                        aria-hidden="true"
                        className={cn(
                          "col-start-1 row-start-1 size-4 transition-[opacity,transform] duration-150 ease-snappy motion-reduce:transition-none",
                          volume === 0 && "scale-75 opacity-0"
                        )}
                      />
                      <VolumeX
                        aria-hidden="true"
                        className={cn(
                          "col-start-1 row-start-1 size-4 transition-[opacity,transform] duration-150 ease-snappy motion-reduce:transition-none",
                          volume !== 0 && "scale-75 opacity-0"
                        )}
                      />
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Center transport: Rewind 10s, Play/Pause with ripple, Forward 10s */}
            <div
              className={cn(
                "pointer-events-none absolute inset-x-0 top-[46%] z-20 flex -translate-y-1/2 items-center justify-center gap-3.5 transition-opacity duration-300 ease-snappy motion-reduce:transition-none",
                hidden && "opacity-0"
              )}
            >
              <button
                aria-label="Rewind 10 seconds"
                className={cn(
                  controlSurface,
                  control,
                  "pointer-events-auto size-9",
                  hidden && "pointer-events-none"
                )}
                onClick={() => seekBy(-10)}
                type="button"
              >
                <RotateCcw className="size-4" strokeWidth={2} aria-hidden="true" />
              </button>

              <AnimatePresence>
                {seekFlash && (
                  <motion.span
                    animate={{ opacity: 1, y: -48 }}
                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums backdrop-blur-sm"
                    exit={{ opacity: 0, y: -60 }}
                    initial={{ opacity: 0, y: -38 }}
                    key={seekFlash.id}
                    transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  >
                    {seekFlash.label}
                  </motion.span>
                )}
              </AnimatePresence>

              <button
                aria-label={playing ? "Pause video" : "Play video"}
                className={cn(
                  controlSurface,
                  control,
                  "pointer-events-auto relative size-12",
                  hidden && "pointer-events-none"
                )}
                onClick={() => onPlayingChange?.(!playing)}
                type="button"
              >
                <span className="grid place-items-center">
                  <Play
                    aria-hidden="true"
                    className={cn(
                      "col-start-1 row-start-1 ml-0.5 size-5 fill-current transition-[opacity,transform] duration-150 ease-snappy motion-reduce:transition-none",
                      playing && "scale-75 opacity-0"
                    )}
                  />
                  <Pause
                    aria-hidden="true"
                    className={cn(
                      "col-start-1 row-start-1 size-5 fill-current transition-[opacity,transform] duration-150 ease-snappy motion-reduce:transition-none",
                      !playing && "scale-75 opacity-0"
                    )}
                  />
                </span>
                {pulseKey > 0 && !reduce && (
                  <motion.span
                    animate={{ opacity: 0, scale: 1.65 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-md border-2 border-white/70"
                    initial={{ opacity: 0.75, scale: 1 }}
                    key={pulseKey}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                  />
                )}
              </button>

              <button
                aria-label="Forward 10 seconds"
                className={cn(
                  controlSurface,
                  control,
                  "pointer-events-auto size-9",
                  hidden && "pointer-events-none"
                )}
                onClick={() => seekBy(10)}
                type="button"
              >
                <RotateCw className="size-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            {/* Bottom info & interactive timeline */}
            <div
              className={cn(
                "pointer-events-none absolute inset-x-4 bottom-3.5 z-20 transition-[opacity,transform] duration-300 ease-snappy motion-reduce:transition-none sm:inset-x-5 sm:bottom-4",
                hidden && "translate-y-2 opacity-0"
              )}
            >
              {subtitle && (
                <p className="mb-0.5 truncate font-mono text-[11px] leading-4 text-white/75">
                  {subtitle}
                </p>
              )}
              {title && (
                <div className="truncate text-sm font-medium tracking-[-0.01em] text-white/95">
                  {title}
                </div>
              )}

              <div
                className={cn(
                  "pointer-events-auto relative mt-2.5 flex h-4 items-center",
                  hidden && "pointer-events-none"
                )}
              >
                <AnimatePresence>
                  {hover && safeDuration > 0 && (
                    <motion.span
                      animate={{ opacity: 1, y: 0 }}
                      className="pointer-events-none absolute bottom-5 -translate-x-1/2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums backdrop-blur-sm"
                      exit={{ opacity: 0, y: 4 }}
                      initial={{ opacity: 0, y: 4 }}
                      style={{ left: hover.left }}
                      transition={{ duration: 0.14 }}
                    >
                      {chapterAt(hover.time) && (
                        <span className="block max-w-40 truncate font-space-grotesk text-white/80">
                          {chapterAt(hover.time)!.title}
                        </span>
                      )}
                      {formatTime(hover.time)}
                    </motion.span>
                  )}
                </AnimatePresence>

                {trimHighlight && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-cyan-400/45"
                    style={trimHighlight}
                  />
                )}

                <input
                  onPointerLeave={() => setHover(null)}
                  onPointerMove={(event) => {
                    if (safeDuration <= 0) return
                    const box = event.currentTarget.getBoundingClientRect()
                    if (box.width <= 0) return
                    const ratio = Math.max(
                      0,
                      Math.min(1, (event.clientX - box.left) / box.width)
                    )
                    const clampedLeft = Math.max(
                      24,
                      Math.min(box.width - 24, ratio * box.width)
                    )
                    setHover({ left: clampedLeft, time: ratio * safeDuration })
                  }}
                  aria-label="Video progress"
                  aria-valuetext={`${formatTime(time)} of ${formatTime(safeDuration)}`}
                  className={cn(
                    slider,
                    "relative z-10 h-1 w-full transition-[height] duration-150 hover:h-1.5"
                  )}
                  max={safeDuration || 1}
                  min={0}
                  step="any"
                  onChange={(event) => onSeek?.(Number(event.target.value))}
                  style={{
                    background: `linear-gradient(to right, white ${progress}%, rgba(255,255,255,0.25) ${progress}%)`
                  }}
                  type="range"
                  value={time}
                />

                {safeDuration > 0 &&
                  sortedChapters
                    .filter(
                      (chapter) => chapter.start > 0 && chapter.start < safeDuration
                    )
                    .map((chapter) => (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 z-20 h-2 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-black/70"
                        key={chapter.start}
                        style={{
                          left: `${(chapter.start / safeDuration) * 100}%`
                        }}
                      />
                    ))}
              </div>

              <div className="mt-1 flex justify-between font-mono text-[11px] leading-4 text-white/70 tabular-nums">
                <span className="flex min-w-0 items-center gap-1.5">
                  {formatTime(time)}
                  {currentChapter && (
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span
                        animate={{ opacity: 1, y: 0 }}
                        className="truncate font-space-grotesk text-white/75"
                        exit={{ opacity: 0, y: -4 }}
                        initial={{ opacity: 0, y: 4 }}
                        key={currentChapter.title}
                        transition={{
                          duration: 0.2,
                          ease: [0.23, 1, 0.32, 1]
                        }}
                      >
                        · {currentChapter.title}
                      </motion.span>
                    </AnimatePresence>
                  )}
                </span>
                <span>{formatTime(safeDuration)}</span>
              </div>

              {fullscreenError && (
                <p className="mt-1.5 text-xs leading-4 text-amber-300">
                  {fullscreenError}
                </p>
              )}
            </div>
          </>
        )}

        {overlaySlot}
      </section>
  )
}

export default VideoPlayer
