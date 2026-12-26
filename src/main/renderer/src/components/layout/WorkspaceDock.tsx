import { useLocation, useNavigate } from "react-router-dom"
import { SketchTabs, Tab, TabList } from "@/components/ui/sketch-tabs"
import { useT } from "@/lib/i18n"
import { useInstagramStore } from "@/lib/stores/instagramStore"
import { exportActive, useLocalExport } from "@/lib/stores/localExportStore"
import { useLocalMedia } from "@/lib/stores/localMediaStore"
import { usePinterestStore } from "@/lib/stores/pinterestStore"
import { usePlaylistStore } from "@/lib/stores/playlistStore"
import { useAppStore } from "@/lib/stores/store"
import { useTikTokStore } from "@/lib/stores/tiktokStore"
import { useYouTubeStore } from "@/lib/stores/youtubeStore"

export function WorkspaceDock() {
  const t = useT()
  const location = useLocation()
  const navigate = useNavigate()
  const selectedPlatform = useAppStore((s) => s.selectedPlatform)
  const showMediaDetails = useAppStore((s) => s.showMediaDetails)
  const hasYouTubeMedia = useYouTubeStore((s) => Boolean(s.videoInfo))
  const hasPlaylistMedia = usePlaylistStore((s) => Boolean(s.playlistInfo))
  const hasPinterestMedia = usePinterestStore((s) => Boolean(s.info))
  const hasTikTokMedia = useTikTokStore((s) => Boolean(s.info))
  const hasInstagramMedia = useInstagramStore((s) => Boolean(s.info))

  const hasOpenLocalMedia = useLocalMedia((s) => Boolean(s.source))
  const isExportingLocal = useLocalExport(
    (s) => exportActive(s.snapshot) || s.pending
  )

  // Mirror HomePage's exact detail-view condition so WorkspaceDock can never
  // vanish when HeroSection is on screen (e.g. after YouTube reset, search clear,
  // or platform switches).
  const hasActiveDetailData =
    selectedPlatform === "youtube"
      ? hasYouTubeMedia || hasPlaylistMedia
      : selectedPlatform === "pinterest"
        ? hasPinterestMedia
        : selectedPlatform === "tiktok"
          ? hasTikTokMedia
          : hasInstagramMedia
  const isShowingDetailLayout = showMediaDetails && hasActiveDetailData

  const isHome = location.pathname === "/" && !isShowingDetailLayout
  const isFormatter = location.pathname === "/media"

  if (!isHome && !isFormatter) {
    return null
  }

  const activeMode = isFormatter ? "format" : "download"
  const showFormatDot = !isFormatter && (hasOpenLocalMedia || isExportingLocal)

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[var(--chrome-top)] z-30 flex justify-center px-3">
      <SketchTabs
        value={activeMode}
        onValueChange={(next) => {
          const target = next === "format" ? "/media" : "/"
          if (location.pathname !== target) {
            navigate(target)
          }
        }}
        roughness={1.5}
        className="pointer-events-auto app-no-drag"
      >
        <TabList aria-label={t("dock.label")} className="items-center">
          <Tab value="download">{t("dock.downloader")}</Tab>
          <Tab value="format">
            <span className="inline-flex items-center gap-1.5">
              <span>{t("dock.formatter")}</span>
              {showFormatDot && (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"
                />
              )}
            </span>
          </Tab>
        </TabList>
      </SketchTabs>
    </div>
  )
}
