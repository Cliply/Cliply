import { systemApi } from "@/lib/api"
import { BUY_ME_A_COFFEE_URL, DISCORD_INVITE_URL } from "@/lib/community"
import { useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { motion } from "framer-motion"
import { Coffee } from "lucide-react"

interface FeedbackCardProps {
  className?: string
}

function DiscordMark({ className }: { className?: string }) {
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

const pillClass = cn(
  "inline-flex h-9 touch-manipulation items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium",
  "bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-950",
  "dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-700/75 dark:hover:text-white",
  "transition-[background-color,color,transform] duration-150 ease-snappy active:scale-[0.97] motion-reduce:transition-none",
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
)

export function FeedbackCard({ className }: FeedbackCardProps) {
  const t = useT()

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className={cn(
        "relative z-0 rounded-2xl border border-slate-300/60 bg-white/60 p-3.5 backdrop-blur-sm",
        "dark:border-slate-700/60 dark:bg-slate-800/40",
        "font-space-grotesk",
        className
      )}
    >
      <p className="px-0.5 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {t("feedback.title")}
        </span>{" "}
        · {t("feedback.subtitle")}
      </p>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <a
          href={DISCORD_INVITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            event.preventDefault()
            void systemApi.openExternal(DISCORD_INVITE_URL)
          }}
          className={pillClass}
        >
          <DiscordMark className="size-3.5 shrink-0 text-[#5865F2] dark:text-[#7983F5]" />
          <span className="truncate">{t("feedback.cta")}</span>
        </a>

        <a
          href={BUY_ME_A_COFFEE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            event.preventDefault()
            void systemApi.openExternal(BUY_ME_A_COFFEE_URL)
          }}
          className={pillClass}
        >
          <Coffee
            aria-hidden="true"
            className="size-3.5 shrink-0 text-slate-500 dark:text-slate-300"
          />
          <span className="truncate">{t("feedback.donate")}</span>
        </a>
      </div>
    </motion.div>
  )
}
