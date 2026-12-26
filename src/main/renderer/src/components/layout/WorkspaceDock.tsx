import { ArrowDownToLine, WandSparkles } from "lucide-react"
import { useLocation } from "react-router-dom"
import { DockNav, DockNavItem } from "@/components/ui/dock-nav"
import { useT } from "@/lib/i18n"
import { exportActive, useLocalExport } from "@/lib/stores/localExportStore"
import { useLocalMedia } from "@/lib/stores/localMediaStore"

export function WorkspaceDock() {
  const t = useT()
  const location = useLocation()
  const hasOpenLocalMedia = useLocalMedia((s) => Boolean(s.source))
  const isExportingLocal = useLocalExport(
    (s) => exportActive(s.snapshot) || s.pending
  )

  const isFormatter = location.pathname === "/media"
  const isDownloader = location.pathname === "/"

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3">
      <DockNav
        aria-label={t("dock.label")}
        magnification={1.15}
        distance={165}
        className="pointer-events-auto"
      >
        <DockNavItem
          to="/"
          showLabel
          active={isDownloader}
          icon={<ArrowDownToLine className="size-[17px]" strokeWidth={2} />}
          label={t("dock.downloader")}
          hint={t("dock.downloaderHint")}
        />
        <DockNavItem
          to="/media"
          showLabel
          active={isFormatter}
          statusDot={!isFormatter && (hasOpenLocalMedia || isExportingLocal)}
          icon={<WandSparkles className="size-[17px]" strokeWidth={2} />}
          label={t("dock.formatter")}
          hint={
            hasOpenLocalMedia || isExportingLocal
              ? t("media.return")
              : t("dock.formatterHint")
          }
        />
      </DockNav>
    </div>
  )
}
