import { DownloadsToggle } from "@/components/downloads/DownloadsToggle"
import { QuickFeedbackPopover } from "@/components/feedback/QuickFeedbackPopover"
import { LocaleToggle } from "@/components/ui/locale-toggle"
import { MenuVertical } from "@/components/ui/menu-vertical"
import { ModeToggle } from "@/components/ui/mode-toggle"
import { systemApi, updaterApi } from "@/lib/api"
import { DISCORD_INVITE_URL } from "@/lib/community"
import { cookieActions } from "@/lib/stores/cookieStore"
import { exportActive, isOutboundDragging, useLocalExport } from "@/lib/stores/localExportStore"
import { localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { useT } from "@/lib/i18n"
import { motion } from "framer-motion"
import { Upload } from "lucide-react"
import { useState, type DragEvent } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { useAppStore } from "@/lib/stores/store"
import { SearchCard } from "./SearchCard"

export function HeroSection() {
  const { selectedPlatform } = useAppStore()
  const t = useT()
  const navigate = useNavigate()
  const mediaBusy = useLocalMedia((s) => s.busy)
  const mediaExporting = useLocalExport((s) => exportActive(s.snapshot) || s.pending)
  const [heroDragActive, setHeroDragActive] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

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
  const handleCheckForUpdates = async () => {
    try {
      await updaterApi.checkForUpdates()
    } catch (error) {
      console.error("Failed to check for updates:", error)
      toast.error(t("hero.updateCheckFailed"), {
        description:
          error instanceof Error
            ? error.message
            : t("hero.updateCheckFailedBody")
      })
    }
  }

  return (
    <section
      onDragOver={handleHeroDragOver}
      onDragLeave={handleHeroDragLeave}
      onDrop={(event) => void handleHeroDrop(event)}
      className="relative flex min-h-screen w-full flex-col overflow-hidden"
    >
      {heroDragActive && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-cyan-500 bg-cyan-500/10 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-500/40 bg-white/95 px-5 py-3 font-mono text-sm font-medium text-cyan-800 shadow-2xl dark:bg-slate-900/95 dark:text-cyan-200">
            <Upload className="size-4 text-cyan-500" aria-hidden="true" />
            <span>{t("media.dropOverlay")}</span>
          </div>
        </div>
      )}
      {/* Menu - top left for wider phones, tablets, desktop */}
      <div className="absolute top-[var(--chrome-top)] left-2 z-20 hidden sm:block">
        <MenuVertical
          menuItems={[
            // about and github used to sit in a row along the bottom edge.
            // Four items in one column is a menu; two up here and two down
            // there was the same navigation split across opposite corners.
            //
            // about leads because it answers what this thing is, which is the
            // one question a first-time user actually has - and the page it
            // opens has titled itself "about" the whole time. The menu was the
            // only place still calling it the disclaimer.
            {
              label: t("menu.about"),
              href: "/disclaimer"
            },
            {
              label: t("menu.feedback"),
              onClick: () => setFeedbackOpen((prev) => !prev)
            },
            {
              label: t("menu.update"),
              onClick: handleCheckForUpdates
            },
            // cookies came out of here once the line in the top chrome started
            // offering the same dialog. That one reaches people while they are
            // wondering why downloads keep failing; this one only ever found
            // the users who already went looking, and two doors to the same
            // room made the menu longer for nothing
            {
              label: t("menu.donate"),
              href: "https://buymeacoffee.com/itssdevk",
              external: true
            },
            {
              label: t("menu.github"),
              href: "https://github.com/Cliply/Cliply/",
              external: true
            }
          ]}
          color="#0891b2"
          skew={-2}
        />
        <QuickFeedbackPopover
          open={feedbackOpen}
          setOpen={setFeedbackOpen}
          hideTrigger
          side="bottom"
          align="start"
          className="ml-4 mt-1 block"
        />
      </div>

      {/* Language and mode toggles, with the downloads toggle under them - top right */}
      <div className="absolute top-[var(--chrome-top)] right-6 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <LocaleToggle />
          <ModeToggle />
        </div>

        {/*
          on its own line on the home page, right-aligned under `ModeToggle`
          and in the cluster's own gap: the two switches above it set how the
          app looks, and the way into the downloads panel is a different kind
          of thing sitting in the same corner. The other layouts keep it beside
          `ModeToggle`, where there is no locale switch and the header is a bar
          rather than open space
        */}
        <DownloadsToggle />
      </div>

      {/*
        top center, where "latest announcement" used to link out to github
        discussions.

        the cookie dialog was reachable from the menu and from the toast on a
        failure, and both of those need something to have already gone wrong.
        This is the one place it is offered before the user hits the wall - and
        someone whose downloads keep failing is far likelier to read a line
        about that than a link to an announcements page.
      */}
      {selectedPlatform === "youtube" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="absolute top-[var(--chrome-top)] left-1/2 -translate-x-1/2 z-20"
        >
          <button
            onClick={() => cookieActions.open()}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors duration-200 hover:underline underline-offset-4"
            style={{
              fontFamily:
                'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
            }}
          >
            {t("hero.cookieHint")}
          </button>
        </motion.div>
      )}

      {/* Dark gradient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:opacity-100 opacity-0 transition-opacity duration-300" />

      {/* Light gradient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 dark:opacity-0 opacity-100 transition-opacity duration-300" />

      {/* Subtle noise texture overlay */}
      <div className="absolute inset-0 opacity-10 dark:opacity-20 transition-opacity duration-300">
        <div className="h-full w-full bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8ZGVmcz4KICAgIDxwYXR0ZXJuIGlkPSJub2lzZSIgd2lkdGg9IjQiIGhlaWdodD0iNCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgIDxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9IjAuMSIvPgogICAgPC9wYXR0ZXJuPgogIDwvZGVmcz4KICA8cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI25vaXNlKSIvPgo8L3N2Zz4K')] opacity-50" />
      </div>

      {/* Main content - Search centered, text above */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4 pb-3 pt-20 [@media(max-height:680px)]:pt-10">
        <div className="mx-auto w-full max-w-4xl">
          {/* Brand name - positioned above the centered search */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            className="mb-8 text-center sm:mb-10 [@media(max-height:680px)]:mb-4"
          >
            <h1
              className="text-5xl sm:text-6xl md:text-7xl font-light text-slate-900 dark:text-white tracking-tight [@media(max-height:680px)]:text-5xl"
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
              className="mt-4 text-lg sm:text-xl text-slate-600 dark:text-slate-400 font-mono max-w-lg mx-auto [@media(max-height:680px)]:mt-2 [@media(max-height:680px)]:text-base"
              style={{
                fontFamily:
                  'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
              }}
            >
              {t("hero.tagline")}{" "}
              <span className="text-cyan-500">(&gt;ᴗ•)</span>
            </motion.p>
          </motion.div>

          {/* Search card - this will be centered in viewport */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
          >
            <SearchCard platform={selectedPlatform} />
            <p className="mt-5 px-4 text-center font-mono text-xs leading-relaxed text-slate-500 dark:text-slate-400 [@media(max-height:680px)]:mt-3">
              {t("community.homePrompt")}{" "}
              <a
                href={DISCORD_INVITE_URL}
                onClick={(event) => {
                  event.preventDefault()
                  void systemApi.openExternal(DISCORD_INVITE_URL)
                }}
                className="rounded-sm text-cyan-600 underline decoration-cyan-600/30 underline-offset-4 transition-colors hover:text-cyan-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("community.homeLink")}
              </a>
            </p>
          </motion.div>
        </div>
      </div>

      {/*
        the donate ask, sitting still rather than interrupting anything.

        two constraints, both learned the hard way. Plain words, because a line
        nobody parses does no work. And not the first person: naming a person
        and then asking for money reads as pleading however carefully it is
        worded, so the one person is a detail of the sentence, never its
        subject.

        being the only thing along the bottom edge is what gives it any weight,
        which is why about and github moved up into the menu instead of sitting
        beside it competing for the same glance.
      */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 1.0 }}
        className="relative z-20 shrink-0 px-4 pb-32 pt-2 [@media(max-height:680px)]:pb-28"
      >
        <p
          className="text-center text-xs leading-relaxed text-slate-400 dark:text-slate-500"
          style={{
            fontFamily:
              'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
          }}
        >
          <span className="block">{t("hero.footerFree")}</span>
          <span className="block">
            {t("hero.footerUseful")}{" "}
            <a
              href="https://buymeacoffee.com/itssdevk"
              onClick={(event) => { event.preventDefault(); void systemApi.openExternal("https://buymeacoffee.com/itssdevk") }}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-500 underline underline-offset-4 transition-colors duration-200 hover:text-cyan-500 dark:text-slate-400 dark:hover:text-cyan-400"
            >
              {t("hero.donate")}
            </a>
          </span>
        </p>
      </motion.div>

      {/* Subtle bottom fade */}
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-slate-200 dark:from-slate-900 to-transparent" />
    </section>
  )
}
