import { useState, type DragEvent, type ReactNode } from "react"
import { motion } from "framer-motion"
import { Upload } from "lucide-react"
import { toast } from "sonner"
import { DownloadsToggle } from "@/components/downloads/DownloadsToggle"
import { QuickFeedbackPopover } from "@/components/feedback/QuickFeedbackPopover"
import { LocaleToggle } from "@/components/ui/locale-toggle"
import { MenuVertical } from "@/components/ui/menu-vertical"
import { ModeToggle } from "@/components/ui/mode-toggle"
import { systemApi, updaterApi } from "@/lib/api"
import { BUY_ME_A_COFFEE_URL, DISCORD_INVITE_URL } from "@/lib/community"
import { useT } from "@/lib/i18n"
import {
  hasActionableUpdate,
  updateActions,
  useUpdateStore
} from "@/lib/stores/updateStore"
import { cn } from "@/lib/utils"

const MONO =
  'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'

function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
    </svg>
  )
}

export interface LandingShellProps {
  children: ReactNode
  dragOverlayVisible?: boolean
  dragOverlayLabel?: string
  onDragOver?: (event: DragEvent<HTMLElement>) => void
  onDragLeave?: (event: DragEvent<HTMLElement>) => void
  onDrop?: (event: DragEvent<HTMLElement>) => void
  centerClassName?: string
}

/**
 * Common landing chrome shared across the Downloader (`/`) and Formatter (`/media`
 * empty state) screens so top-left menu, top-right locale/theme/downloads cluster,
 * background atmosphere, and bottom passive donate footer stay pixel-identical
 * when switching modes.
 */
export function LandingShell({
  children,
  dragOverlayVisible = false,
  dragOverlayLabel,
  onDragOver,
  onDragLeave,
  onDrop,
  centerClassName
}: LandingShellProps) {
  const t = useT()
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const hasUpdate = useUpdateStore(hasActionableUpdate)

  const handleCheckForUpdates = async () => {
    if (updateActions.reveal()) {
      return
    }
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
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative flex min-h-screen w-full flex-col overflow-hidden"
    >
      {dragOverlayVisible && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-cyan-500 bg-cyan-500/10 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-500/40 bg-white/95 px-5 py-3 font-mono text-sm font-medium text-cyan-800 shadow-2xl dark:bg-slate-900/95 dark:text-cyan-200">
            <Upload className="size-4 text-cyan-500" aria-hidden="true" />
            <span>{dragOverlayLabel ?? t("media.dropOverlay")}</span>
          </div>
        </div>
      )}

      {/* Menu - top left */}
      <div className="absolute left-2 top-[var(--chrome-top)] z-20 hidden sm:block app-no-drag">
        <MenuVertical
          menuItems={[
            {
              label: t("menu.about"),
              href: "/disclaimer"
            },
            {
              label: t("menu.update"),
              badge: hasUpdate,
              onClick: handleCheckForUpdates
            },
            {
              label: t("menu.github"),
              href: "https://github.com/Cliply/Cliply/",
              external: true
            },
            {
              label: t("menu.feedback"),
              onClick: () => setFeedbackOpen((prev) => !prev)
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

      {/* Aligned 2x2 top-right rectangle: [en · ru | theme] above [discord | downloads] */}
      <div className="absolute right-6 top-[var(--chrome-top)] z-20 grid grid-cols-[1fr_auto] items-center gap-2 app-no-drag">
        <LocaleToggle className="w-full" />
        <ModeToggle />
        <a
          href={DISCORD_INVITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          translate="no"
          onClick={(event) => {
            event.preventDefault()
            void systemApi.openExternal(DISCORD_INVITE_URL)
          }}
          style={{ fontFamily: MONO }}
          className={cn(
            "inline-flex h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-xl border px-3.5 text-sm shadow-lg backdrop-blur-sm",
            "transition-[background-color,border-color,color,transform] duration-150 ease-snappy active:scale-[0.97] motion-reduce:transition-none",
            "border-slate-300/50 bg-white/80 text-slate-700 hover:bg-slate-100/80 hover:text-slate-950",
            "dark:border-slate-700/50 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-700/70 dark:hover:text-white",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50"
          )}
        >
          <DiscordIcon className="size-4 shrink-0 text-[#5865F2] dark:text-[#7983F5]" />
          <span>discord</span>
        </a>
        <DownloadsToggle />
      </div>

      {/* Dark gradient background */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 opacity-0 transition-opacity duration-300 dark:opacity-100" />

      {/* Light gradient background */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 opacity-100 transition-opacity duration-300 dark:opacity-0" />

      {/* Subtle noise texture overlay */}
      <div className="pointer-events-none absolute inset-0 opacity-10 transition-opacity duration-300 dark:opacity-20">
        <div className="h-full w-full bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8ZGVmcz4KICAgIDxwYXR0ZXJuIGlkPSJub2lzZSIgd2lkdGg9IjQiIGhlaWdodD0iNCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgIDxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9IjAuMSIvPgogICAgPC9wYXR0ZXJuPgogIDwvZGVmcz4KICA8cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI25vaXNlKSIvPgo8L3N2Zz4K')] opacity-50" />
      </div>

      {/* Center workspace slot */}
      <div
        className={cn(
          "relative z-10 flex flex-1 items-center justify-center px-4 pb-3 pt-20 [@media(max-height:680px)]:pt-14",
          centerClassName
        )}
      >
        {children}
      </div>

      {/* Passive donate footer */}
      <div className="relative z-20 shrink-0 px-4 pb-6 pt-2">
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
              href={BUY_ME_A_COFFEE_URL}
              onClick={(event) => {
                event.preventDefault()
                void systemApi.openExternal(BUY_ME_A_COFFEE_URL)
              }}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-500 underline underline-offset-4 transition-colors duration-200 hover:text-cyan-500 dark:text-slate-400 dark:hover:text-cyan-400"
            >
              {t("hero.donate")}
            </a>
          </span>
        </p>
      </div>

      {/* Subtle bottom fade */}
      <motion.div
        aria-hidden="true"
        initial={false}
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-slate-200 to-transparent dark:from-slate-900"
      />
    </section>
  )
}
