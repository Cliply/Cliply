import { useT } from "@/lib/i18n"
import {
  effectiveTrim,
  formatClock,
  parseClockInput,
  primaryVideo,
  sourceDuration
} from "@/lib/local-media-format"
import type { MediaSource } from "@/lib/local-media-types"
import { useLocalExport } from "@/lib/stores/localExportStore"
import { cn } from "@/lib/utils"
import { ArrowRight, Pause, Play, RotateCcw, Scissors } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject
} from "react"

const MIN_GAP = 0.1
const TIMELINE_TICKS = 33
const RULER_STEPS = [0, 0.25, 0.5, 0.75, 1] as const

export function TrimScrubber({
  source,
  player,
  disabled = false,
  embedded = false
}: {
  source: MediaSource
  player: RefObject<HTMLMediaElement | null>
  disabled?: boolean
  embedded?: boolean
}) {
  const t = useT()
  const duration = sourceDuration(source)
  const trim = useLocalExport((s) => s.trim)
  const current = effectiveTrim(source, trim)
  const video = primaryVideo(source)
  const isImagePreview = Boolean(
    video?.codec === "gif" && source.formatNames.includes("gif")
  )

  const trackRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState<"start" | "end" | null>(null)
  const [playing, setPlaying] = useState(false)
  const [startText, setStartText] = useState(() => formatClock(current.start))
  const [endText, setEndText] = useState(() => formatClock(current.end))

  useEffect(() => {
    setStartText(formatClock(current.start))
    setEndText(formatClock(current.end))
  }, [current.start, current.end, source.sourceId])

  useEffect(() => {
    if (disabled) {
      activePointerIdRef.current = null
      setDragging(null)
    }
  }, [disabled, source.sourceId])

  // Update playhead DOM position directly via ref + playing-only rAF so playback
  // glides at 60/120fps with zero React re-renders and strictly 0% idle CPU.
  useEffect(() => {
    const media = player.current
    if (!media || duration <= 0 || isImagePreview) return
    let rafId = 0
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const writePlayhead = () => {
      if (!playheadRef.current) return
      const pct = Math.max(
        0,
        Math.min(100, (media.currentTime / duration) * 100)
      )
      playheadRef.current.style.left = `${pct}%`
    }

    const stopRaf = () => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tick = () => {
      writePlayhead()
      if (!media.paused && !media.ended) {
        rafId = requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const sync = () => {
      const isPlaying = !media.paused && !media.ended
      setPlaying((prev) => (prev === isPlaying ? prev : isPlaying))
      writePlayhead()
      if (isPlaying && !reduceMotion && !rafId) {
        rafId = requestAnimationFrame(tick)
      } else if (!isPlaying) {
        stopRaf()
      }
    }

    sync()
    media.addEventListener("timeupdate", sync)
    media.addEventListener("play", sync)
    media.addEventListener("pause", sync)
    media.addEventListener("ended", sync)
    media.addEventListener("seeked", sync)
    return () => {
      stopRaf()
      media.removeEventListener("timeupdate", sync)
      media.removeEventListener("play", sync)
      media.removeEventListener("pause", sync)
      media.removeEventListener("ended", sync)
      media.removeEventListener("seeked", sync)
    }
  }, [player, duration, source.sourceId, isImagePreview])

  const rulerLabels = useMemo(() => {
    if (duration <= MIN_GAP) return []
    const showTenths = duration < 12
    return RULER_STEPS.map((ratio) =>
      formatClock(duration * ratio, showTenths)
    )
  }, [duration])

  if (duration <= MIN_GAP) return null

  const startPct = Math.max(0, Math.min(100, (current.start / duration) * 100))
  const endPct = Math.max(
    startPct,
    Math.min(100, (current.end / duration) * 100)
  )

  const applyRange = (
    nextStart: number,
    nextEnd: number,
    seekSide?: "start" | "end"
  ) => {
    const clampedStart = Math.max(0, Math.min(nextStart, duration - MIN_GAP))
    const clampedEnd = Math.max(
      clampedStart + MIN_GAP,
      Math.min(nextEnd, duration)
    )
    useLocalExport.setState({ trim: { start: clampedStart, end: clampedEnd } })
    const media = player.current
    if (media && seekSide) {
      const seekTo = seekSide === "start" ? clampedStart : clampedEnd
      try {
        media.currentTime = Math.max(0, Math.min(duration, seekTo))
        if (playheadRef.current && duration > 0) {
          playheadRef.current.style.left = `${Math.max(0, Math.min(100, (seekTo / duration) * 100))}%`
        }
      } catch {
        /* ignore unready media seek */
      }
    }
    return { start: clampedStart, end: clampedEnd }
  }

  const timeFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    return ratio * duration
  }

  const handlePointerDown =
    (which: "start" | "end") => (event: PointerEvent<HTMLButtonElement>) => {
      if (disabled || activePointerIdRef.current !== null) return
      event.preventDefault()
      event.stopPropagation()
      activePointerIdRef.current = event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(which)
      player.current?.pause()
    }

  const handlePointerMove =
    (which: "start" | "end") => (event: PointerEvent<HTMLButtonElement>) => {
      if (
        dragging !== which ||
        disabled ||
        activePointerIdRef.current !== event.pointerId
      ) {
        return
      }
      const next = timeFromPointer(event.clientX)
      if (which === "start") {
        applyRange(Math.min(next, current.end - MIN_GAP), current.end, "start")
      } else {
        applyRange(current.start, Math.max(next, current.start + MIN_GAP), "end")
      }
    }

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    if (!dragging || activePointerIdRef.current !== event.pointerId) return
    activePointerIdRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setDragging(null)
  }

  const handleHandleKeyDown =
    (which: "start" | "end") => (event: KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return
      const step = event.shiftKey ? 1 : 0.1
      if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault()
        if (which === "start") {
          applyRange(current.start - step, current.end, "start")
        } else {
          applyRange(current.start, current.end - step, "end")
        }
      } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault()
        if (which === "start") {
          applyRange(current.start + step, current.end, "start")
        } else {
          applyRange(current.start, current.end + step, "end")
        }
      } else if (event.key === "Home") {
        event.preventDefault()
        if (which === "start") applyRange(0, current.end, "start")
        else applyRange(current.start, current.start + MIN_GAP, "end")
      } else if (event.key === "End") {
        event.preventDefault()
        if (which === "start") applyRange(current.end - MIN_GAP, current.end, "start")
        else applyRange(current.start, duration, "end")
      }
    }

  const commitStartInput = () => {
    const parsed = parseClockInput(startText)
    if (parsed == null) {
      setStartText(formatClock(current.start))
      return
    }
    const applied = applyRange(parsed, current.end, "start")
    setStartText(formatClock(applied.start))
    setEndText(formatClock(applied.end))
  }

  const commitEndInput = () => {
    const parsed = parseClockInput(endText)
    if (parsed == null) {
      setEndText(formatClock(current.end))
      return
    }
    const applied = applyRange(current.start, parsed, "end")
    setStartText(formatClock(applied.start))
    setEndText(formatClock(applied.end))
  }

  const toggleLoopPlayback = () => {
    const media = player.current
    if (!media) return
    if (!media.paused) {
      useLocalExport.setState({ loopPlayback: false })
      media.pause()
      return
    }
    useLocalExport.setState({ loopPlayback: true })
    if (
      media.currentTime < current.start ||
      media.currentTime >= current.end - 0.05
    ) {
      media.currentTime = current.start
    }
    void media.play().catch(() => {
      useLocalExport.setState({ loopPlayback: false })
    })
  }

  return (
    <div
      className={cn(
        "shrink-0 font-space-grotesk",
        embedded
          ? "border-t border-slate-200/80 bg-white/75 px-5 py-4 dark:border-slate-700/70 dark:bg-slate-900/55"
          : "rounded-2xl border-2 border-slate-300/50 bg-white/70 p-4 shadow-lg backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/50"
      )}
    >
      {/* Top row: Trim label + duration pill on left; Start/End capsules + Loop/Reset on right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <Scissors
            className="size-3.5 text-cyan-600 dark:text-cyan-400"
            aria-hidden="true"
          />
          <span>{t("media.trimRange")}</span>
          <span
            className={cn(
              "rounded-md px-2 py-0.5 font-mono text-[11px] tabular-nums",
              current.trimmed
                ? "bg-cyan-500/15 font-semibold text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300"
                : "bg-slate-200/75 text-slate-600 dark:bg-slate-700/75 dark:text-slate-300"
            )}
          >
            {current.trimmed
              ? formatClock(current.duration)
              : t("media.trimFull")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Start timecode capsule */}
          <div className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 shadow-sm focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/30 dark:border-slate-700/85 dark:bg-slate-900/85">
            <label
              htmlFor="trim-start"
              className="shrink-0 select-none font-mono text-[10px] text-slate-500 dark:text-slate-400"
            >
              {t("media.trimStart")}
            </label>
            <input
              id="trim-start"
              name="trimStart"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              value={startText}
              onChange={(e) => setStartText(e.target.value)}
              onBlur={commitStartInput}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitStartInput()
              }}
              className="w-14 bg-transparent text-right font-mono text-xs font-medium tabular-nums text-slate-900 focus:outline-none disabled:opacity-50 dark:text-white"
            />
            {!isImagePreview && (
              <button
                type="button"
                disabled={disabled}
                aria-label={t("media.setStart")}
                title={`${t("media.setStart")} (I)`}
                onClick={() => {
                  const now = player.current?.currentTime ?? 0
                  if (now < current.end - MIN_GAP) applyRange(now, current.end)
                }}
                className="ml-1 shrink-0 touch-manipulation border-l border-slate-200/80 pl-1.5 font-mono text-[10px] font-medium text-slate-500 transition-[transform,color] duration-150 ease-snappy hover:text-cyan-700 focus-visible:outline-none focus-visible:text-cyan-700 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700/80 dark:text-slate-400 dark:hover:text-cyan-300"
              >
                {t("media.inShort")}
              </button>
            )}
          </div>

          <ArrowRight
            className="size-3 shrink-0 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />

          {/* End timecode capsule */}
          <div className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 shadow-sm focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/30 dark:border-slate-700/85 dark:bg-slate-900/85">
            <label
              htmlFor="trim-end"
              className="shrink-0 select-none font-mono text-[10px] text-slate-500 dark:text-slate-400"
            >
              {t("media.trimEnd")}
            </label>
            <input
              id="trim-end"
              name="trimEnd"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              value={endText}
              onChange={(e) => setEndText(e.target.value)}
              onBlur={commitEndInput}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEndInput()
              }}
              className="w-14 bg-transparent text-right font-mono text-xs font-medium tabular-nums text-slate-900 focus:outline-none disabled:opacity-50 dark:text-white"
            />
            {!isImagePreview && (
              <button
                type="button"
                disabled={disabled}
                aria-label={t("media.setEnd")}
                title={`${t("media.setEnd")} (O)`}
                onClick={() => {
                  const now = player.current?.currentTime ?? duration
                  if (now > current.start + MIN_GAP) {
                    applyRange(current.start, now)
                  }
                }}
                className="ml-1 shrink-0 touch-manipulation border-l border-slate-200/80 pl-1.5 font-mono text-[10px] font-medium text-slate-500 transition-[transform,color] duration-150 ease-snappy hover:text-cyan-700 focus-visible:outline-none focus-visible:text-cyan-700 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700/80 dark:text-slate-400 dark:hover:text-cyan-300"
              >
                {t("media.outShort")}
              </button>
            )}
          </div>

          {!isImagePreview && (
            <button
              type="button"
              disabled={disabled}
              title={`${t(playing ? "media.pauseSelection" : "media.playSelection")} (Space)`}
              onClick={toggleLoopPlayback}
              className="inline-flex h-8 touch-manipulation items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 font-mono text-[11px] text-slate-700 shadow-sm transition-[transform,border-color,color] duration-150 ease-snappy hover:border-cyan-400/70 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700/85 dark:bg-slate-900/85 dark:text-slate-300 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
            >
              {playing ? (
                <Pause className="size-3" aria-hidden="true" />
              ) : (
                <Play className="size-3" aria-hidden="true" />
              )}
              <span>
                {playing ? t("media.pauseSelection") : t("media.playSelection")}
              </span>
            </button>
          )}

          {current.trimmed && (
            <button
              type="button"
              disabled={disabled}
              aria-label={t("media.trimReset")}
              title={t("media.trimReset")}
              onClick={() => {
                useLocalExport.setState({ loopPlayback: false })
                applyRange(0, duration, "start")
              }}
              className="inline-flex h-8 touch-manipulation items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 font-mono text-[11px] text-slate-600 shadow-sm transition-[transform,border-color,color] duration-150 ease-snappy hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700/85 dark:bg-slate-900/85 dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>{t("media.trimReset")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tactile 36px Studio Filmstrip Ruler + Active Trim Selection */}
      <div
        ref={trackRef}
        onClick={(event) => {
          if (disabled || dragging || isImagePreview) return
          const time = timeFromPointer(event.clientX)
          const media = player.current
          if (media) {
            try {
              const clamped = Math.max(0, Math.min(duration, time))
              media.currentTime = clamped
              if (playheadRef.current && duration > 0) {
                playheadRef.current.style.left = `${(clamped / duration) * 100}%`
              }
            } catch {
              /* ignore */
            }
          }
        }}
        className="relative mt-3.5 flex h-10 cursor-pointer select-none items-center touch-none"
      >
        <div className="relative h-9 w-full overflow-hidden rounded-xl border border-slate-200/90 bg-slate-100/95 dark:border-slate-700/80 dark:bg-slate-800/90">
          {/* Studio timeline cadence ticks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-between px-3"
          >
            {Array.from({ length: TIMELINE_TICKS }).map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  "w-px rounded-full",
                  idx % 8 === 0
                    ? "h-4 bg-slate-300 dark:bg-slate-600"
                    : idx % 4 === 0
                      ? "h-2.5 bg-slate-300/85 dark:bg-slate-600/80"
                      : "h-1.5 bg-slate-200 dark:bg-slate-700"
                )}
              />
            ))}
          </div>

          {/* Dimmed trimmed-out curtains */}
          {startPct > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-slate-300/50 dark:bg-slate-950/60"
              style={{ width: `${startPct}%` }}
            />
          )}
          {endPct < 100 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 bg-slate-300/50 dark:bg-slate-950/60"
              style={{ width: `${Math.max(0, 100 - endPct)}%` }}
            />
          )}

          {/* Active trim window */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 border-y-2 border-cyan-500/85 bg-cyan-500/15 dark:border-cyan-400/80 dark:bg-cyan-400/15"
            style={{
              left: `${startPct}%`,
              width: `${Math.max(0, endPct - startPct)}%`
            }}
          />
        </div>

        {/* Playhead needle + top cap */}
        {!isImagePreview && (
          <div
            ref={playheadRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 rounded-full bg-slate-900 shadow-sm dark:bg-white"
            style={{ left: "0%" }}
          >
            <span className="absolute -top-0.5 left-1/2 size-2 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white dark:bg-white dark:ring-slate-900" />
          </div>
        )}

        {/* Start handle */}
        <button
          type="button"
          role="slider"
          aria-label={`${t("media.trimRange")}: ${t("media.trimStart")}`}
          aria-valuemin={0}
          aria-valuemax={Number(current.end.toFixed(2))}
          aria-valuenow={Number(current.start.toFixed(2))}
          aria-valuetext={formatClock(current.start)}
          disabled={disabled}
          onPointerDown={handlePointerDown("start")}
          onPointerMove={handlePointerMove("start")}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleHandleKeyDown("start")}
          style={{ left: `${startPct}%` }}
          className={cn(
            "absolute flex h-9 w-3.5 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-lg border border-cyan-600 bg-cyan-600 shadow-md",
            dragging === "start" ? "z-30" : startPct > 85 ? "z-20" : "z-10",
            "transition-transform duration-150 ease-snappy [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-cyan-400 dark:bg-cyan-400"
          )}
        >
          <span className="h-3.5 w-0.5 rounded-full bg-white dark:bg-slate-950" />
        </button>

        {/* End handle */}
        <button
          type="button"
          role="slider"
          aria-label={`${t("media.trimRange")}: ${t("media.trimEnd")}`}
          aria-valuemin={Number(current.start.toFixed(2))}
          aria-valuemax={Number(duration.toFixed(2))}
          aria-valuenow={Number(current.end.toFixed(2))}
          aria-valuetext={formatClock(current.end)}
          disabled={disabled}
          onPointerDown={handlePointerDown("end")}
          onPointerMove={handlePointerMove("end")}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleHandleKeyDown("end")}
          style={{ left: `${endPct}%` }}
          className={cn(
            "absolute flex h-9 w-3.5 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-lg border border-cyan-600 bg-cyan-600 shadow-md",
            dragging === "end" ? "z-30" : "z-10",
            "transition-transform duration-150 ease-snappy [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-cyan-400 dark:bg-cyan-400"
          )}
        >
          <span className="h-3.5 w-0.5 rounded-full bg-white dark:bg-slate-950" />
        </button>
      </div>

      {/* Time ruler labels underneath track */}
      {rulerLabels.length > 0 && (
        <div
          aria-hidden="true"
          className="mt-1.5 flex select-none items-center justify-between px-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500"
        >
          {rulerLabels.map((label, idx) => (
            <span key={idx}>{label}</span>
          ))}
        </div>
      )}
    </div>
  )
}
