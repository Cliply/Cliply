import { useLocation } from "react-router-dom"
import { DockNav, DockNavItem } from "@/components/ui/dock-nav"
import { useT } from "@/lib/i18n"
import { exportActive, useLocalExport } from "@/lib/stores/localExportStore"
import { useLocalMedia } from "@/lib/stores/localMediaStore"

/**
 * Cohesive bespoke 20x20 icons authored in matching 1.75px rounded geometry
 * with subtle dual-tone depth so the two modes read instantaneously as
 * Download (media stream into local tray) vs Format (cinema frame + transcode spark).
 */
function DownloadModeIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="size-[18px]"
      aria-hidden="true"
    >
      <path
        d="M3.75 13.25v1.5A2.25 2.25 0 0 0 6 17h8a2.25 2.25 0 0 0 2.25-2.25v-1.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 3.25v9.25m0 0-3.25-3.25M10 12.5l3.25-3.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FormatModeIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="size-[18px]"
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="3.75"
        width="13.25"
        height="11.25"
        rx="2.75"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M7.85 7.45v3.85l3.2-1.925-3.2-1.925Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="m16.1 12.1.55 1.65 1.65.55-1.65.55-.55 1.65-.55-1.65-1.65-.55 1.65-.55.55-1.65Z"
        fill="currentColor"
      />
    </svg>
  )
}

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
          icon={<DownloadModeIcon />}
          label={t("dock.downloader")}
          hint={t("dock.downloaderHint")}
        />
        <DockNavItem
          to="/media"
          showLabel
          active={isFormatter}
          statusDot={!isFormatter && (hasOpenLocalMedia || isExportingLocal)}
          icon={<FormatModeIcon />}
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
