import { useState, type DragEvent } from "react"
import { motion } from "framer-motion"
import { useNavigate } from "react-router-dom"
import { LandingShell } from "@/components/layout/LandingShell"
import { useT } from "@/lib/i18n"
import { cookieActions } from "@/lib/stores/cookieStore"
import { exportActive, isOutboundDragging, useLocalExport } from "@/lib/stores/localExportStore"
import { localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { useAppStore } from "@/lib/stores/store"
import { SearchCard } from "./SearchCard"

export function HeroSection() {
  const { selectedPlatform } = useAppStore()
  const t = useT()
  const navigate = useNavigate()
  const mediaBusy = useLocalMedia((s) => s.busy)
  const mediaExporting = useLocalExport((s) => exportActive(s.snapshot) || s.pending)
  const [heroDragActive, setHeroDragActive] = useState(false)

  const handleHeroDragOver = (event: DragEvent<HTMLElement>) => {
    if (isOutboundDragging()) return
    if (!event.dataTransfer?.types?.includes("Files")) return
    event.preventDefault()
    event.dataTransfer.dropEffect = mediaBusy || mediaExporting ? "none" : "copy"
    if (!mediaBusy && !mediaExporting) setHeroDragActive(true)
  }

  const handleHeroDragLeave = (event: DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setHeroDragActive(false)
  }

  const handleHeroDrop = async (event: DragEvent<HTMLElement>) => {
    if (isOutboundDragging()) return
    event.preventDefault()
    setHeroDragActive(false)
    if (mediaBusy || mediaExporting) return
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    if (await localMediaActions.openDroppedFile(file)) navigate("/media")
  }

  return (
    <LandingShell
      dragOverlayVisible={heroDragActive}
      dragOverlayLabel={t("media.dropOverlay")}
      onDragOver={handleHeroDragOver}
      onDragLeave={handleHeroDragLeave}
      onDrop={(event) => void handleHeroDrop(event)}
    >
      <div className="mx-auto w-full max-w-4xl">
        {/* Brand name - positioned above the centered search */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
          className="mb-8 text-center sm:mb-10 [@media(max-height:680px)]:mb-4"
        >
          <h1
            className="text-5xl font-light tracking-tight text-slate-900 sm:text-6xl md:text-7xl dark:text-white [@media(max-height:680px)]:text-5xl"
            style={{
              fontFamily:
                'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
            }}
          >
            cliply
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mx-auto mt-4 max-w-lg font-mono text-lg text-slate-600 sm:text-xl dark:text-slate-400 [@media(max-height:680px)]:mt-2 [@media(max-height:680px)]:text-base"
            style={{
              fontFamily:
                'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
            }}
          >
            {t("hero.tagline")}{" "}
            <span className="text-cyan-500">(&gt;ᴗ•)</span>
          </motion.p>
        </motion.div>

        {/* Search card */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
        >
          <SearchCard platform={selectedPlatform} />
          {selectedPlatform === "youtube" && (
            <div className="mt-4 flex flex-col items-center px-4 text-center font-mono text-xs leading-relaxed text-slate-500 dark:text-slate-400 [@media(max-height:680px)]:mt-3">
              <button
                type="button"
                onClick={() => cookieActions.open()}
                className="rounded-sm text-xs text-slate-500 transition-colors duration-200 hover:text-cyan-600 hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500 dark:text-slate-400 dark:hover:text-cyan-400"
              >
                {t("hero.cookieHint")}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </LandingShell>
  )
}
