import { Button } from "@/components/ui/button"
import { CompactPicker } from "@/components/ui/compact-picker"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useT } from "@/lib/i18n"
import {
  audioStreams,
  defaultAudioStream,
  effectiveTrim,
  estimateCompressionPreview,
  formatBytes,
  isSmartCopyConvert,
  primaryVideo
} from "@/lib/local-media-format"
import type {
  AudioOutputFormat,
  CompressTargetMb,
  ConvertPreset,
  FormatTab,
  GifPreset,
  LocalExportRequest,
  MaxFrameRate,
  MaxResolutionHeight,
  MediaSource
} from "@/lib/local-media-types"
import {
  exportActive,
  hasVisibleExportStatus,
  localExportActions,
  useLocalExport
} from "@/lib/stores/localExportStore"
import { cn } from "@/lib/utils"
import { Cpu, FileVideo, Minimize2, Music2, Sparkles, VolumeX, Zap } from "lucide-react"
import type { ReactNode } from "react"
import { ExportStatus } from "./LocalExportStatus"

const TAB_ORDER: readonly FormatTab[] = ["convert", "compress", "audio", "gif"]

function MuteAudioToggle({
  name,
  checked,
  disabled,
  label,
  onChange
}: {
  name: string
  checked: boolean
  disabled: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer touch-manipulation select-none items-center justify-between rounded-xl border border-slate-200/70 bg-white/70 px-3 py-2 text-xs text-slate-700 transition-colors duration-150 hover:border-slate-300 focus-within:ring-2 focus-within:ring-cyan-500/60 dark:border-slate-700/60 dark:bg-slate-900/40 dark:text-slate-300 dark:hover:border-slate-600">
      <span className="flex items-center gap-2">
        <VolumeX className="size-3.5 text-slate-500" aria-hidden="true" />
        <span>{label}</span>
      </span>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded accent-cyan-600 focus-visible:outline-none"
      />
    </label>
  )
}

function CapabilityNotice({ visible, message }: { visible: boolean; message: string }) {
  if (!visible) return null
  return (
    <p
      role="alert"
      className="rounded-xl border border-amber-300/60 bg-amber-50/80 px-3 py-2 font-mono text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300"
    >
      {message}
    </p>
  )
}

function ExportPrimaryButton({
  disabled,
  onClick,
  children
}: {
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-11 w-full touch-manipulation rounded-xl border-2 border-cyan-600 bg-cyan-600 text-sm font-semibold text-white shadow-lg transition-[transform,background-color,box-shadow] duration-150 ease-snappy hover:border-cyan-700 hover:bg-cyan-700 hover:shadow-xl active:scale-[0.98] motion-reduce:transition-none disabled:opacity-50"
    >
      {children}
    </Button>
  )
}

export function UnifiedFormatCard({
  source,
  busy
}: {
  source: MediaSource
  busy: boolean
}) {
  const t = useT()
  const tab = useLocalExport((s) => s.tab)
  const trim = useLocalExport((s) => s.trim)
  const convertPreset = useLocalExport((s) => s.convertPreset)
  const maxHeight = useLocalExport((s) => s.maxHeight)
  const maxFps = useLocalExport((s) => s.maxFps)
  const mute = useLocalExport((s) => s.mute)
  const compressTargetMb = useLocalExport((s) => s.compressTargetMb)
  const audioFormat = useLocalExport((s) => s.audioFormat)
  const audioStreamIndex = useLocalExport((s) => s.audioStreamIndex)
  const gifPreset = useLocalExport((s) => s.gifPreset)
  const active = useLocalExport((s) => exportActive(s.snapshot) || s.pending)
  const hasExportStatus = useLocalExport((s) => hasVisibleExportStatus(s, source.sourceId))

  const video = primaryVideo(source)
  const tracks = audioStreams(source)
  const defaultTrack = defaultAudioStream(source)
  const effectiveAudioIndex = audioStreamIndex ?? defaultTrack?.index ?? null
  const hasVideo = Boolean(video)
  const hasAudio = tracks.length > 0
  const trimWindow = effectiveTrim(source, trim)
  const disabled = busy || active
  const tabCapability = source.capabilities?.[tab]
  const capabilityUnavailable = tabCapability?.status === "unavailable"
  const durationUnknownNotice =
    capabilityUnavailable && tabCapability?.reason === "FORMAT_DURATION_UNKNOWN"

  const smartCopy = hasVideo && isSmartCopyConvert(source, convertPreset, trim, maxHeight, maxFps, mute)
  const compressPreview = hasVideo
    ? estimateCompressionPreview(source, compressTargetMb, trim, mute)
    : null

  const convertOptions: { value: ConvertPreset; label: string }[] = [
    { value: "mp4", label: `${t("media.preset.mp4")} — ${t("media.preset.mp4Detail")}` },
    { value: "hevc", label: `${t("media.preset.hevc")} — ${t("media.preset.hevcDetail")}` },
    { value: "av1", label: `${t("media.preset.av1")} — ${t("media.preset.av1Detail")}` },
    { value: "webm", label: `${t("media.preset.webm")} — ${t("media.preset.webmDetail")}` },
    { value: "prores", label: `${t("media.preset.prores")} — ${t("media.preset.proresDetail")}` },
    { value: "mkv", label: `${t("media.preset.mkv")} — ${t("media.preset.mkvDetail")}` },
    { value: "mov", label: `${t("media.preset.mov")} — ${t("media.preset.movDetail")}` }
  ]

  const resolutionOptions: { value: string; label: string }[] = [
    { value: "original", label: t("media.keepOriginal") },
    { value: "2160", label: "4K (2160p)" },
    { value: "1440", label: "1440p" },
    { value: "1080", label: "1080p" },
    { value: "720", label: "720p" },
    { value: "480", label: "480p" }
  ]

  const fpsOptions: { value: string; label: string }[] = [
    { value: "original", label: t("media.keepOriginal") },
    { value: "60", label: "60\u00A0fps" },
    { value: "30", label: "30\u00A0fps" },
    { value: "24", label: "24\u00A0fps" }
  ]

  const audioFormatOptions: { value: AudioOutputFormat; label: string }[] = [
    { value: "mp3", label: t("media.audio.mp3") },
    { value: "m4a", label: t("media.audio.m4a") },
    { value: "wav", label: t("media.audio.wav") },
    { value: "flac", label: t("media.audio.flac") },
    { value: "opus", label: t("media.audio.opus") }
  ]

  const gifOptions: { value: GifPreset; label: string }[] = [
    { value: "crisp", label: t("media.gif.crisp") },
    { value: "compact", label: t("media.gif.compact") },
    { value: "hd", label: t("media.gif.hd") }
  ]

  const sizePills: { value: CompressTargetMb; title: string; sub: string }[] = [
    { value: 10, title: t("media.size10"), sub: t("media.size10Sub") },
    { value: 25, title: t("media.size25"), sub: t("media.size25Sub") },
    { value: 50, title: t("media.size50"), sub: t("media.size50Sub") },
    { value: null, title: t("media.sizeBalanced"), sub: t("media.sizeBalancedSub") }
  ]

  const buildRequest = (): LocalExportRequest => {
    const trimPayload = trimWindow.trimmed
      ? { start: trimWindow.start, end: trimWindow.end }
      : null
    if (tab === "convert") {
      return {
        operation: "convert",
        sourceId: source.sourceId,
        preset: convertPreset,
        trim: trimPayload,
        maxHeight,
        maxFps,
        mute
      }
    }
    if (tab === "compress") {
      return {
        operation: "compress",
        sourceId: source.sourceId,
        targetMb: compressTargetMb,
        trim: trimPayload,
        mute
      }
    }
    if (tab === "gif") {
      return {
        operation: "gif",
        sourceId: source.sourceId,
        preset: gifPreset,
        trim: trimPayload
      }
    }
    return {
      operation: "audio",
      sourceId: source.sourceId,
      format: audioFormat,
      ...(effectiveAudioIndex != null ? { streamIndex: effectiveAudioIndex } : {}),
      trim: trimPayload
    }
  }

  const convertExt =
    convertPreset === "prores" || convertPreset === "mov"
      ? "MOV"
      : convertPreset === "webm"
        ? "WEBM"
        : convertPreset === "mkv"
          ? "MKV"
          : "MP4"

  const gifTooLong = trimWindow.duration > 120
  const activeTabIndex = Math.max(0, TAB_ORDER.indexOf(tab))

  return (
    <div
      className={cn(
        "rounded-2xl border-2 border-slate-300/50 bg-white/65 shadow-xl backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-800/45",
        "font-space-grotesk"
      )}
    >
      <Tabs
        value={tab}
        onValueChange={(next) => useLocalExport.setState({ tab: next as FormatTab })}
        className="w-full"
      >
        <div className="p-5 pb-0">
          <TabsList className="relative grid h-9 w-full grid-cols-4 rounded-xl border border-slate-200/60 bg-slate-100/70 p-1 dark:border-slate-700/60 dark:bg-slate-900/50">
            {/* Compositor-accelerated sliding active pill (zero layout thrash) */}
            <span
              aria-hidden="true"
              style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-lg bg-white shadow-sm transition-transform duration-200 ease-snappy motion-reduce:transition-none dark:bg-slate-700/90"
            />
            <TabsTrigger
              value="convert"
              disabled={!hasVideo}
              className="relative z-10 flex touch-manipulation items-center gap-1 rounded-lg px-1.5 text-xs data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
            >
              <FileVideo className="size-3.5 shrink-0 xl:hidden 2xl:inline" aria-hidden="true" />
              <span className="truncate">{t("media.tabConvert")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="compress"
              disabled={!hasVideo}
              className="relative z-10 flex touch-manipulation items-center gap-1 rounded-lg px-1.5 text-xs data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
            >
              <Minimize2 className="size-3.5 shrink-0 xl:hidden 2xl:inline" aria-hidden="true" />
              <span className="truncate">{t("media.tabCompress")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="audio"
              disabled={!hasAudio}
              className="relative z-10 flex touch-manipulation items-center gap-1 rounded-lg px-1.5 text-xs data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
            >
              <Music2 className="size-3.5 shrink-0 xl:hidden 2xl:inline" aria-hidden="true" />
              <span className="truncate">{t("media.tabAudio")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="gif"
              disabled={!hasVideo}
              className="relative z-10 flex touch-manipulation items-center gap-1 rounded-lg px-1.5 text-xs data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
            >
              <Sparkles className="size-3.5 shrink-0 xl:hidden 2xl:inline" aria-hidden="true" />
              <span className="truncate">{t("media.tabGif")}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* CONVERT TAB */}
        <TabsContent value="convert" className="m-0 space-y-4 p-5 pt-4">
          <p className="text-pretty text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {hasVideo ? t("media.convertIntro") : t("media.videoRequiredNotice")}
          </p>

          {hasVideo && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="convert-preset" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t("media.outputFormat")}
                </label>
                <CompactPicker
                  id="convert-preset"
                  label={t("media.outputFormat")}
                  value={convertPreset}
                  options={convertOptions}
                  disabled={disabled}
                  onSelect={(preset) => useLocalExport.setState({ convertPreset: preset })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label htmlFor="convert-res" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t("media.maxResolution")}
                  </label>
                  <CompactPicker
                    id="convert-res"
                    label={t("media.maxResolution")}
                    value={maxHeight ? String(maxHeight) : "original"}
                    options={resolutionOptions}
                    disabled={disabled}
                    onSelect={(val) =>
                      useLocalExport.setState({
                        maxHeight: val === "original" ? null : (Number(val) as MaxResolutionHeight)
                      })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="convert-fps" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t("media.maxFps")}
                  </label>
                  <CompactPicker
                    id="convert-fps"
                    label={t("media.maxFps")}
                    value={maxFps ? String(maxFps) : "original"}
                    options={fpsOptions}
                    disabled={disabled}
                    onSelect={(val) =>
                      useLocalExport.setState({
                        maxFps: val === "original" ? null : (Number(val) as MaxFrameRate)
                      })
                    }
                  />
                </div>
              </div>

              {hasAudio && (
                <MuteAudioToggle
                  name="convertMuteAudio"
                  checked={mute}
                  disabled={disabled}
                  label={t("media.muteAudio")}
                  onChange={(checked) => useLocalExport.setState({ mute: checked })}
                />
              )}

              <div
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl border border-slate-200/60 bg-slate-50/80 px-3 py-2 font-mono text-[11px] text-slate-600 dark:border-slate-700/50 dark:bg-slate-900/40 dark:text-slate-300"
              >
                {smartCopy ? (
                  <>
                    <Zap className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>{t("media.instantCopyBadge")}</span>
                  </>
                ) : (
                  <>
                    <Cpu className="size-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                    <span>{t("media.transcodeBadge")}</span>
                  </>
                )}
              </div>

              <CapabilityNotice
                visible={durationUnknownNotice}
                message={t("media.error.FORMAT_DURATION_UNKNOWN")}
              />

              <ExportPrimaryButton
                disabled={disabled || capabilityUnavailable}
                onClick={() => void localExportActions.exportNow(buildRequest())}
              >
                {t("media.exportCtaConvert", { ext: convertExt })}
              </ExportPrimaryButton>
            </>
          )}
        </TabsContent>

        {/* COMPRESS TAB */}
        <TabsContent value="compress" className="m-0 space-y-4 p-5 pt-4">
          <p className="text-pretty text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {t("media.compressIntro")}
          </p>

          <div className="space-y-2">
            <span id="target-size-label" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t("media.targetSize")}
            </span>
            <div role="radiogroup" aria-labelledby="target-size-label" className="grid grid-cols-2 gap-2">
              {sizePills.map((pill) => {
                const selected = compressTargetMb === pill.value
                return (
                  <button
                    key={String(pill.value)}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => useLocalExport.setState({ compressTargetMb: pill.value })}
                    className={cn(
                      "flex touch-manipulation flex-col items-start rounded-xl border-2 px-3 py-2 text-left transition-[transform,border-color,background-color] duration-150 ease-snappy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.98] motion-reduce:transition-none disabled:opacity-40",
                      selected
                        ? "border-cyan-600 bg-cyan-50/90 text-slate-900 dark:border-cyan-400 dark:bg-cyan-950/40 dark:text-white"
                        : "border-slate-200/70 bg-white/70 text-slate-700 hover:border-slate-300 dark:border-slate-700/60 dark:bg-slate-900/40 dark:text-slate-300"
                    )}
                  >
                    <span className="font-mono text-xs font-semibold tabular-nums">{pill.title}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{pill.sub}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {hasAudio && (
            <MuteAudioToggle
              name="compressMuteAudio"
              checked={mute}
              disabled={disabled}
              label={t("media.muteAudio")}
              onChange={(checked) => useLocalExport.setState({ mute: checked })}
            />
          )}

          {compressPreview && (
            <div
              aria-live="polite"
              className="space-y-1.5 rounded-xl border border-slate-200/60 bg-slate-50/80 px-3 py-2 font-mono text-[11px] tabular-nums text-slate-600 dark:border-slate-700/50 dark:bg-slate-900/40 dark:text-slate-300"
            >
              <p>
                {t("media.compressEstimate", {
                  height: compressPreview.height,
                  fps: compressPreview.fps,
                  kbps: compressPreview.videoKbps,
                  size: formatBytes(compressPreview.estimatedBytes)
                })}
              </p>
              {compressPreview.lowBitrate && compressTargetMb != null && (
                <p className="text-pretty text-amber-700 dark:text-amber-400">
                  {t("media.compressLowBitrate", { mb: compressTargetMb })}
                </p>
              )}
            </div>
          )}

          <CapabilityNotice
            visible={durationUnknownNotice}
            message={t("media.error.FORMAT_DURATION_UNKNOWN")}
          />

          <ExportPrimaryButton
            disabled={disabled || !hasVideo || capabilityUnavailable}
            onClick={() => void localExportActions.exportNow(buildRequest())}
          >
            {t("media.exportCtaCompress")}
          </ExportPrimaryButton>
        </TabsContent>

        {/* AUDIO TAB */}
        <TabsContent value="audio" className="m-0 space-y-4 p-5 pt-4">
          <p className="text-pretty text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {hasAudio ? t("media.audioIntro") : t("media.noAudio")}
          </p>

          {hasAudio && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="audio-format" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t("media.audioFormatLabel")}
                </label>
                <CompactPicker
                  id="audio-format"
                  label={t("media.audioFormatLabel")}
                  value={audioFormat}
                  options={audioFormatOptions}
                  disabled={disabled}
                  onSelect={(fmt) => useLocalExport.setState({ audioFormat: fmt })}
                />
              </div>

              {tracks.length > 1 && (
                <div className="space-y-1.5">
                  <label htmlFor="local-audio-track" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t("media.selectAudio")}
                  </label>
                  <CompactPicker
                    id="local-audio-track"
                    label={t("media.selectAudio")}
                    value={String(effectiveAudioIndex ?? tracks[0].index)}
                    options={tracks.map((tr) => ({
                      value: String(tr.index),
                      label: [
                        `#${tr.index}`,
                        tr.codec?.toUpperCase(),
                        tr.language,
                        tr.title
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    }))}
                    disabled={disabled}
                    onSelect={(val) => useLocalExport.setState({ audioStreamIndex: Number(val) })}
                  />
                </div>
              )}

              <CapabilityNotice
                visible={durationUnknownNotice}
                message={t("media.error.FORMAT_DURATION_UNKNOWN")}
              />

              <ExportPrimaryButton
                disabled={disabled || capabilityUnavailable}
                onClick={() => void localExportActions.exportNow(buildRequest())}
              >
                {t("media.exportCtaAudio", { ext: audioFormat.toUpperCase() })}
              </ExportPrimaryButton>
            </>
          )}
        </TabsContent>

        {/* GIF TAB */}
        <TabsContent value="gif" className="m-0 space-y-4 p-5 pt-4">
          <p className="text-pretty text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {t("media.gifIntro")}
          </p>

          <div className="space-y-1.5">
            <label htmlFor="gif-preset" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t("media.gifQuality")}
            </label>
            <CompactPicker
              id="gif-preset"
              label={t("media.gifQuality")}
              value={gifPreset}
              options={gifOptions}
              disabled={disabled}
              onSelect={(preset) => useLocalExport.setState({ gifPreset: preset })}
            />
          </div>

          {trimWindow.duration > 20 && (
            <p
              aria-live="polite"
              className="rounded-xl border border-amber-300/60 bg-amber-50/80 px-3 py-2 font-mono text-[11px] text-pretty text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300"
            >
              {gifTooLong ? t("media.gifTooLongWarning") : t("media.gifLongWarning")}
            </p>
          )}

          <CapabilityNotice
            visible={durationUnknownNotice}
            message={t("media.error.FORMAT_DURATION_UNKNOWN")}
          />

          <ExportPrimaryButton
            disabled={disabled || !hasVideo || gifTooLong || capabilityUnavailable}
            onClick={() => void localExportActions.exportNow(buildRequest())}
          >
            {t("media.exportCtaGif")}
          </ExportPrimaryButton>
        </TabsContent>
      </Tabs>

      {hasExportStatus && (
        <div className="border-t border-slate-200/60 p-5 pt-4 dark:border-slate-700/50">
          <ExportStatus sourceId={source.sourceId} />
        </div>
      )}
    </div>
  )
}
