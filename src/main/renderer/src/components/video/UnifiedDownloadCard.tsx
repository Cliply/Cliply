import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  pinterestApi,
  tiktokApi,
  instagramApi,
  type InstagramVideoInfoResponse,
  validateTimeRange,
  type AudioTrack,
  type PinterestVideoInfoResponse,
  type QualityTier,
  type TikTokVideoInfoResponse
} from "@/lib/api"
import { useSimplePlatformDownload } from "@/lib/hooks/useSimplePlatformDownload"
import { useT } from "@/lib/i18n"
import { usePinterestStore } from "@/lib/stores/pinterestStore"
import { useInstagramStore } from "@/lib/stores/instagramStore"
import { useTikTokStore } from "@/lib/stores/tiktokStore"
import { useYouTubeStore } from "@/lib/stores/youtubeStore"
import { cn } from "@/lib/utils"
import { motion } from "framer-motion"
import { useState } from "react"
import { AudioDownloadButton } from "./AudioDownloadButton"
import { AudioFormatDropdown } from "./AudioFormatDropdown"
import { AudioTrackDropdown } from "./AudioTrackDropdown"
import { TimeRangeSelector } from "./TimeRangeSelector"
import { VideoDownloadButton } from "./VideoDownloadButton"
import { VideoQualityDropdown } from "./VideoQualityDropdown"
import { VideoTimeRangeSelector } from "./VideoTimeRangeSelector"

type YouTubeDownloadCardProps = {
  platform?: "youtube"
  videoInfo: {
    duration: number
    quality_tiers: QualityTier[]
    audio_tracks?: AudioTrack[]
  }
  className?: string
}

type PinterestDownloadCardProps = {
  platform: "pinterest"
  pinInfo: PinterestVideoInfoResponse
  className?: string
}

type TikTokDownloadCardProps = {
  platform: "tiktok"
  tikTokInfo: TikTokVideoInfoResponse
  className?: string
}

type InstagramDownloadCardProps = {
  platform: "instagram"
  instagramInfo: InstagramVideoInfoResponse
  className?: string
}

type UnifiedDownloadCardProps =
  | YouTubeDownloadCardProps
  | PinterestDownloadCardProps
  | TikTokDownloadCardProps
  | InstagramDownloadCardProps

export function UnifiedDownloadCard(props: UnifiedDownloadCardProps) {
  if (props.platform === "pinterest") {
    return (
      <PinterestDownloadCard
        pinInfo={props.pinInfo}
        className={props.className}
      />
    )
  }

  if (props.platform === "tiktok") {
    return (
      <TikTokDownloadCard
        tikTokInfo={props.tikTokInfo}
        className={props.className}
      />
    )
  }

  if (props.platform === "instagram") {
    return (
      <InstagramDownloadCard
        instagramInfo={props.instagramInfo}
        className={props.className}
      />
    )
  }

  return (
    <YouTubeDownloadCard
      videoInfo={props.videoInfo}
      className={props.className}
    />
  )
}

function YouTubeDownloadCard({
  videoInfo,
  className
}: {
  videoInfo: {
    duration: number
    quality_tiers: QualityTier[]
    audio_tracks?: AudioTrack[]
  }
  className?: string
}) {
  const { audioTimeRange, selectedAudioMode, videoTimeRange, selectedTier } =
    useYouTubeStore()
  const t = useT()

  const [isVideoQualityDropdownOpen, setIsVideoQualityDropdownOpen] =
    useState(false)
  const [activeTab, setActiveTab] = useState("video")

  const isValidAudioTimeRange = validateTimeRange(
    audioTimeRange.start,
    audioTimeRange.end,
    videoInfo.duration
  ).isValid

  const showAudioFormatDropdown = isValidAudioTimeRange
  const showAudioDownloadButton = showAudioFormatDropdown && !!selectedAudioMode

  const isValidVideoTimeRange = validateTimeRange(
    videoTimeRange.start,
    videoTimeRange.end,
    videoInfo.duration
  ).isValid

  const showVideoQualityDropdown = isValidVideoTimeRange
  const showVideoDownloadButton = showVideoQualityDropdown && !!selectedTier

  const audioTracks = videoInfo.audio_tracks ?? []

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 }}
      className={cn(
        "relative z-20 rounded-2xl border-2 transition-all duration-200",
        "dark:bg-slate-800/40 dark:border-slate-700/50 dark:backdrop-blur-sm",
        "bg-white/60 border-slate-300/50 backdrop-blur-sm",
        "shadow-xl",
        "font-space-grotesk",
        isVideoQualityDropdownOpen && activeTab === "video" && "mb-80",
        className
      )}
    >
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="p-6 pb-0">
          <TabsList className="grid w-full grid-cols-2 bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50">
            <TabsTrigger
              value="video"
              className="flex items-center gap-2 data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:border-slate-600 transition-all duration-200"
            >
              🎬 {t("card.tabVideo")}
            </TabsTrigger>
            <TabsTrigger
              value="audio"
              className="flex items-center gap-2 data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:border-slate-600 transition-all duration-200"
            >
              🎵 {t("card.tabAudio")}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="video" className="p-6 pt-4 m-0">
          <div className="space-y-4">
            <div className="mb-6">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t("card.videoIntro")}
              </p>
            </div>

            <div className="space-y-6">
              <VideoTimeRangeSelector maxDuration={videoInfo.duration} />

              <VideoQualityDropdown
                tiers={videoInfo.quality_tiers}
                isVisible={showVideoQualityDropdown}
                onOpenChange={setIsVideoQualityDropdownOpen}
              />

              {/* no video to download means no language to pick for it - the
                  audio tab still offers the choice */}
              <AudioTrackDropdown
                tracks={audioTracks}
                isVisible={showVideoQualityDropdown && !!selectedTier}
              />

              <VideoDownloadButton
                maxDuration={videoInfo.duration}
                isVisible={showVideoDownloadButton}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="audio" className="p-6 pt-4 m-0">
          <div className="space-y-4">
            <div className="mb-6">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t("card.audioIntro")}
              </p>
            </div>

            <div className="space-y-6">
              <TimeRangeSelector maxDuration={videoInfo.duration} />

              <AudioFormatDropdown isVisible={showAudioFormatDropdown} />

              <AudioTrackDropdown
                tracks={audioTracks}
                isVisible={showAudioFormatDropdown}
              />

              <AudioDownloadButton
                maxDuration={videoInfo.duration}
                isVisible={showAudioDownloadButton}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </motion.div>
  )
}

// Shared UI for Pinterest and TikTok — both are single-quality, single-button downloads
function SimpleVideoDownloadCard({
  videoInfo,
  subtitle,
  isDownloading,
  onDownload,
  className
}: {
  videoInfo: {
    title: string
    uploader: string
    duration_string?: string | null
  }
  subtitle: string
  isDownloading: boolean
  onDownload: () => void
  className?: string
}) {
  const t = useT()

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 }}
      className={cn(
        "relative z-20 rounded-2xl border-2 transition-all duration-200",
        "dark:bg-slate-800/40 dark:border-slate-700/50 dark:backdrop-blur-sm",
        "bg-white/60 border-slate-300/50 backdrop-blur-sm",
        "shadow-xl font-space-grotesk",
        className
      )}
    >
      <div className="p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-medium text-slate-900 dark:text-white">
            {t("download.video")}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {subtitle}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/60 dark:border-slate-700/60 bg-white/70 dark:bg-slate-900/30 p-4 text-sm text-slate-600 dark:text-slate-400">
          <p className="font-medium text-slate-900 dark:text-white line-clamp-2">
            {videoInfo.title}
          </p>
          <p className="mt-1">
            {t("card.uploader")} {videoInfo.uploader}
          </p>
          <p>
            {videoInfo.duration_string
              ? `${t("card.duration")} ${videoInfo.duration_string}`
              : t("card.unknownDuration")}
          </p>
        </div>

        <Button
          onClick={onDownload}
          disabled={isDownloading}
          className={cn(
            "w-full h-12 text-base font-semibold rounded-xl transition-all duration-200",
            "bg-cyan-600 hover:bg-cyan-700 text-white border-2 border-cyan-600 hover:border-cyan-700",
            "disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
          )}
        >
          {isDownloading ? t("download.inProgress") : t("download.video")}
        </Button>
      </div>
    </motion.div>
  )
}

function PinterestDownloadCard({
  pinInfo,
  className
}: {
  pinInfo: PinterestVideoInfoResponse
  className?: string
}) {
  const t = useT()
  const { isDownloading, handleDownload } = useSimplePlatformDownload({
    platform: "pinterest",
    store: usePinterestStore,
    api: pinterestApi,
    title: pinInfo?.title
  })

  return (
    <SimpleVideoDownloadCard
      videoInfo={pinInfo}
      subtitle={t("card.pinterestSubtitle")}
      isDownloading={isDownloading}
      onDownload={handleDownload}
      className={className}
    />
  )
}

function TikTokDownloadCard({
  tikTokInfo,
  className
}: {
  tikTokInfo: TikTokVideoInfoResponse
  className?: string
}) {
  const t = useT()
  const { isDownloading, handleDownload } = useSimplePlatformDownload({
    platform: "tiktok",
    store: useTikTokStore,
    api: tiktokApi,
    title: tikTokInfo?.title
  })

  return (
    <SimpleVideoDownloadCard
      videoInfo={tikTokInfo}
      subtitle={t("card.tiktokSubtitle")}
      isDownloading={isDownloading}
      onDownload={handleDownload}
      className={className}
    />
  )
}

function InstagramDownloadCard({
  instagramInfo,
  className
}: {
  instagramInfo: InstagramVideoInfoResponse
  className?: string
}) {
  const t = useT()
  const { isDownloading, handleDownload } = useSimplePlatformDownload({
    platform: "instagram",
    store: useInstagramStore,
    api: instagramApi,
    title: instagramInfo?.title
  })

  return (
    <SimpleVideoDownloadCard
      videoInfo={{
        ...instagramInfo,
        duration_string:
          (instagramInfo.duration ?? 0) <= 0
            ? null
            : instagramInfo.duration_string
      }}
      subtitle={t("card.instagramSubtitle")}
      isDownloading={isDownloading}
      onDownload={handleDownload}
      className={className}
    />
  )
}
