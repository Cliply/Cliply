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
import { Pause, Play, RotateCcw, Scissors } from "lucide-react"
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react"

const MIN_GAP = 0.1

export function TrimScrubber({
  source,
  player,
  disabled = false
}: {
  source: MediaSource
  player: RefObject<HTMLMediaElement | null>
  disabled?: boolean
}) {
  const t = useT()
  const duration = sourceDuration(source)
  const trim = useLocalExport((s) => s.trim)
  const current = effectiveTrim(source, trim)
  const video = primaryVideo(source)
  const isImagePreview = Boolean(video?.codec === "gif" && source.formatNames.includes("gif"))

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
      const pct = Math.max(0, Math.min(100, (media.currentTime / duration) * 100))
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

  if (duration <= MIN_GAP) return null

  const startPct = Math.max(0, Math.min(100, (current.start / duration) * 100))
  const endPct = Math.max(startPct, Math.min(100, (current.end / duration) * 100))

  const applyRange = (nextStart: number, nextEnd: number, seekSide?: "start" | "end") => {
    const clampedStart = Math.max(0, Math.min(nextStart, duration - MIN_GAP))
    const clampedEnd = Math.max(clampedStart + MIN_GAP, Math.min(nextEnd, duration))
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

  const handlePointerDown = (which: "start" | "end") => (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled || activePointerIdRef.current !== null) return
    event.preventDefault()
    event.stopPropagation()
    activePointerIdRef.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(which)
    player.current?.pause()
  }

  const handlePointerMove = (which: "start" | "end") => (event: PointerEvent<HTMLButtonElement>) => {
    if (dragging !== which || disabled || activePointerIdRef.current !== event.pointerId) return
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

  const handleHandleKeyDown = (which: "start" | "end") => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    const step = event.shiftKey ? 1 : 0.1
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault()
      if (which === "start") applyRange(current.start - step, current.end, "start")
      else applyRange(current.start, current.end - step, "end")
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault()
      if (which === "start") applyRange(current.start + step, current.end, "start")
      else applyRange(current.start, current.end + step, "end")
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
    if (media.currentTime < current.start || media.currentTime >= current.end - 0.05) {
      media.currentTime = current.start
    }
    void media.play().catch(() => {
      useLocalExport.setState({ loopPlayback: false })
    })
  }

  return (
    <div
      className={cn(
        "rounded-2xl border-2 border-slate-300/50 bg-white/70 p-3.5 backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/50",
        "font-space-grotesk shadow-lg"
      )}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <Scissors className="size-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <span>{t("media.trimRange")}</span>
          <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:bg-slate-700/70 dark:text-slate-200">
            {current.trimmed ? formatClock(current.duration) : t("media.trimFull")}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isImagePreview && (
            <button
              type="button"
              disabled={disabled}
              title={`${t(playing ? "media.pauseSelection" : "media.playSelection")} (Space)`}
              onClick={toggleLoopPlayback}
              className="flex touch-manipulation items-center gap-1 rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-700 transition-[transform,border-color,color] duration-150 ease-snappy hover:border-cyan-400/70 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300"
            >
              {playing ? <Pause className="size-3" aria-hidden="true" /> : <Play className="size-3" aria-hidden="true" />}
              <span>{playing ? t("media.pauseSelection") : t("media.playSelection")}</span>
            </button>
          )}

          {current.trimmed && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                useLocalExport.setState({ loopPlayback: false })
                applyRange(0, duration, "start")
              }}
              className="flex touch-manipulation items-center gap-1 rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-600 transition-[transform,border-color,color] duration-150 ease-snappy hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.97] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>{t("media.trimReset")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Kap-style integrated single-range scrubber track */}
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
        className="relative my-2 flex h-7 cursor-pointer select-none items-center touch-none"
      >
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-700/80">
          <div
            className="absolute inset-y-0 bg-cyan-500/30 dark:bg-cyan-400/25"
            style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
          />
        </div>

        {/* Playhead marker */}
        {!isImagePreview && (
          <div
            ref={playheadRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-slate-900/70 dark:bg-white/80"
            style={{ left: "0%" }}
          />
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
            "absolute flex h-6 w-3.5 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-md border-2 border-cyan-600 bg-white shadow-md",
            dragging === "start" ? "z-30" : startPct > 85 ? "z-20" : "z-10",
            "transition-transform duration-150 ease-snappy [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-cyan-400 dark:bg-slate-900"
          )}
        >
          <span className="h-2.5 w-0.5 rounded-full bg-cyan-600 dark:bg-cyan-400" />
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
            "absolute flex h-6 w-3.5 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-md border-2 border-cyan-600 bg-white shadow-md",
            dragging === "end" ? "z-30" : "z-10",
            "transition-transform duration-150 ease-snappy [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-95 motion-reduce:transition-none disabled:opacity-40 dark:border-cyan-400 dark:bg-slate-900"
          )}
        >
          <span className="h-2.5 w-0.5 rounded-full bg-cyan-600 dark:bg-cyan-400" />
        </button>
      </div>

      {/* Compact precise Start / End time inputs */}
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="trim-start"
            className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400"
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
            className="min-w-0 flex-1 rounded-lg border border-slate-200/80 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:outline-none focus-visible:border-cyan-500 focus-visible:ring-2 focus-visible:ring-cyan-500/40 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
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
              className="shrink-0 touch-manipulation rounded-lg border border-slate-200/80 px-1.5 py-1 font-mono text-[10px] text-slate-500 transition-[transform,border-color,color] duration-150 ease-snappy hover:border-cyan-400 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.96] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700 dark:text-slate-400 dark:hover:text-cyan-300"
            >
              {t("media.inShort")}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <label
            htmlFor="trim-end"
            className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400"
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
            className="min-w-0 flex-1 rounded-lg border border-slate-200/80 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:outline-none focus-visible:border-cyan-500 focus-visible:ring-2 focus-visible:ring-cyan-500/40 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
          />
          {!isImagePreview && (
            <button
              type="button"
              disabled={disabled}
              aria-label={t("media.setEnd")}
              title={`${t("media.setEnd")} (O)`}
              onClick={() => {
                const now = player.current?.currentTime ?? duration
                if (now > current.start + MIN_GAP) applyRange(current.start, now)
              }}
              className="shrink-0 touch-manipulation rounded-lg border border-slate-200/80 px-1.5 py-1 font-mono text-[10px] text-slate-500 transition-[transform,border-color,color] duration-150 ease-snappy hover:border-cyan-400 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.96] motion-reduce:transition-none disabled:opacity-40 dark:border-slate-700 dark:text-slate-400 dark:hover:text-cyan-300"
            >
              {t("media.outShort")}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
