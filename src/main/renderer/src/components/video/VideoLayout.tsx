import { MediaHeader } from "@/components/layout/MediaHeader"
import {
  FeedbackCard,
  UnifiedDownloadCard,
  VideoDetailsCard,
  VideoPlayerFrame
} from "@/components/video"
import { useDownloadPath } from "@/lib/hooks/useDownloadPath"
import { useT } from "@/lib/i18n"
import { useAppStore } from "@/lib/stores/store"
import { useYouTubeStore } from "@/lib/stores/youtubeStore"
import { motion } from "framer-motion"

export function VideoLayout() {
  const { videoInfo, url } = useYouTubeStore()
  const t = useT()
  // the folder the user actually chose, rather than the default this line
  // named whether or not it was still true
  const { downloadPath } = useDownloadPath()

  if (!videoInfo) return null

  return (
    <div className="min-h-screen xl:h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex flex-col xl:overflow-hidden">
      <MediaHeader
        onReset={() => {
          useYouTubeStore.getState().reset()
          useAppStore.getState().setShowMediaDetails(false)
        }}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col xl:flex-row xl:overflow-hidden">
        {/* Left Column - Fixed Video Details & Player (only on xl+) */}
        <div className="w-full xl:w-2/3 flex flex-col p-3 pb-20 lg:p-4 lg:pb-20 space-y-3 lg:space-y-4 xl:overflow-hidden">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex-1 flex flex-col space-y-3 lg:space-y-4 xl:overflow-y-auto xl:h-full"
          >
            {/* Download Info */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="flex-shrink-0 px-1 mb-3"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400 font-space-grotesk">
                {/*
                  no folder, no folder line: naming the wrong one is worse than
                  naming none. the note beside it is true either way and stays
                */}
                {downloadPath && (
                  <>
                    {t("layout.downloadsAt")}{" "}
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {downloadPath.path}
                    </span>{" "}
                    &nbsp;•&nbsp;{" "}
                  </>
                )}
                {t("layout.concurrentNote")}
              </div>
            </motion.div>

            {/* Video Details Card */}
            <div className="flex-shrink-0">
              <VideoDetailsCard videoInfo={videoInfo} />
            </div>

            {/* Video Player - Takes remaining space */}
            <div className="flex-1 min-h-[250px] sm:min-h-[300px] lg:min-h-[350px]">
              <div className="h-full w-full">
                <VideoPlayerFrame url={url} title={videoInfo.title} />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Right Column - Scrollable Download Options */}
        <div className="w-full xl:w-1/3 border-t xl:border-t-0 xl:border-l border-slate-200/50 dark:border-slate-700/50 flex flex-col xl:overflow-hidden">
          <div className="flex-1 xl:overflow-y-auto">
            <div className="p-4 pb-20 lg:p-6 lg:pb-20 space-y-4 lg:space-y-6">
              {/* Slim community & support card at the top */}
              <FeedbackCard />

              {/* Unified Download Card - Replaces both video and audio download cards */}
              <UnifiedDownloadCard videoInfo={videoInfo} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
