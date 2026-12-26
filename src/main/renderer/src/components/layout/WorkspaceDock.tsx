import { useEffect, useRef, useState } from "react"
import { useLocation } from "react-router-dom"
import {
  ArrowDownToLine,
  Bug,
  FolderDown,
  Info,
  Lightbulb,
  MessageSquarePlus,
  SlidersHorizontal
} from "lucide-react"
import {
  DockNav,
  DockNavItem,
  DockNavSeparator,
  DockNavSlot
} from "@/components/ui/dock-nav"
import {
  PopoverForm,
  PopoverFormButton,
  PopoverFormCutOutLeftIcon,
  PopoverFormCutOutRightIcon,
  PopoverFormSeparator,
  PopoverFormSuccess
} from "@/components/ui/popover-form"
import { systemApi } from "@/lib/api"
import { useT } from "@/lib/i18n"
import {
  environmentFields,
  ISSUES_NEW_URL,
  type ReportEnvironment
} from "@/lib/report"
import { useActiveCount, useDownloadsStore } from "@/lib/stores/downloadsStore"
import { exportActive, useLocalExport } from "@/lib/stores/localExportStore"
import { useLocalMedia } from "@/lib/stores/localMediaStore"
import { cn } from "@/lib/utils"

type FeedbackKind = "idea" | "bug"
type FormState = "idle" | "loading" | "success"

function buildQuickFeedbackIssue(
  note: string,
  kind: FeedbackKind,
  route: string,
  env: ReportEnvironment | null
): { url: string; body: string } {
  const clean = note.trim()
  const firstLine = clean.split("\n")[0]?.trim() || "Quick feedback"
  const prefix = kind === "bug" ? "[Bug]" : "[Idea]"
  const title = `${prefix} ${firstLine.slice(0, 72)}`
  const labels = kind === "bug" ? "bug" : "enhancement"

  const envTable = [
    "| Field | Value |",
    "| --- | --- |",
    ...environmentFields(env).map((f) => `| ${f.label} | ${f.value} |`),
    `| Screen | \`${route}\` |`
  ].join("\n")

  const body = [
    kind === "bug" ? "### What went wrong" : "### Idea or feedback",
    clean,
    "### Environment",
    envTable,
    "_Sent via Cliply Quick Feedback._"
  ].join("\n\n")

  const params = new URLSearchParams({
    title,
    labels,
    body: body.slice(0, 6500)
  })

  return {
    url: `${ISSUES_NEW_URL}?${params.toString()}`,
    body
  }
}

function QuickFeedbackPopover() {
  const t = useT()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<FeedbackKind>("idea")
  const [note, setNote] = useState("")
  const [formState, setFormState] = useState<FormState>("idle")
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
      if (formState === "success") {
        setFormState("idle")
        setNote("")
      }
      return
    }
    const focusId = requestAnimationFrame(() => {
      textareaRef.current?.focus()
    })
    return () => cancelAnimationFrame(focusId)
  }, [open, formState])

  const submit = async () => {
    const trimmed = note.trim()
    if (!trimmed || formState !== "idle") return

    setFormState("loading")
    let env: ReportEnvironment | null = null
    try {
      env = (await Promise.resolve(systemApi.getDiagnostics?.())) ?? null
    } catch {
      env = null
    }

    const { url, body } = buildQuickFeedbackIssue(
      trimmed,
      kind,
      location.pathname,
      env
    )

    try {
      await navigator.clipboard?.writeText(body)
    } catch {
      // Clipboard write is best-effort
    }

    try {
      await Promise.resolve(systemApi.openExternal?.(url))
    } catch {
      // Handled gracefully by clipboard fallback
    }

    setFormState("success")
    closeTimerRef.current = setTimeout(() => {
      setOpen(false)
      setFormState("idle")
      setNote("")
      closeTimerRef.current = null
    }, 1700)
  }

  return (
    <PopoverForm
      uid="cliply-dock-feedback"
      side="top"
      align="end"
      width="348px"
      height="220px"
      title={t("dock.feedback")}
      closeLabel={t("dock.feedbackClose")}
      triggerIcon={
        <MessageSquarePlus className="size-3.5 text-cyan-600 dark:text-cyan-400" />
      }
      open={open}
      setOpen={setOpen}
      showCloseButton={formState !== "success"}
      showSuccess={formState === "success"}
      triggerClassName="border-transparent bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800/80 dark:hover:bg-slate-700/80"
      openChild={
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="flex h-full flex-col"
        >
          <div className="flex-1 pt-8">
            <label htmlFor="cliply-quick-feedback" className="sr-only">
              {t("dock.feedbackLabel")}
            </label>
            <textarea
              ref={textareaRef}
              id="cliply-quick-feedback"
              name="feedback"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onKeyDown={(event) => {
                if (
                  (event.metaKey || event.ctrlKey) &&
                  event.key === "Enter" &&
                  formState === "idle"
                ) {
                  event.preventDefault()
                  void submit()
                }
              }}
              placeholder={t("dock.feedbackPlaceholder")}
              required
              className="h-full w-full resize-none bg-transparent px-3.5 pb-2 pt-1 text-xs leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="relative flex h-11 shrink-0 items-center gap-1.5 px-3">
            <PopoverFormSeparator />
            <div className="pointer-events-none absolute left-0 top-0 -translate-x-[1.5px] -translate-y-1/2">
              <PopoverFormCutOutLeftIcon />
            </div>
            <div className="pointer-events-none absolute right-0 top-0 translate-x-[1.5px] -translate-y-1/2 rotate-180">
              <PopoverFormCutOutRightIcon />
            </div>

            <div
              role="group"
              aria-label={t("dock.feedbackType")}
              className="flex items-center gap-1"
            >
              <button
                type="button"
                aria-pressed={kind === "idea"}
                onClick={() => setKind("idea")}
                className={cn(
                  "inline-flex h-6 touch-manipulation items-center gap-1 rounded-md px-2 font-mono text-[11px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-cyan-500",
                  kind === "idea"
                    ? "bg-cyan-500/15 font-medium text-cyan-700 dark:bg-cyan-400/18 dark:text-cyan-300"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                )}
              >
                <Lightbulb className="size-3" aria-hidden="true" />
                <span>{t("dock.feedbackIdea")}</span>
              </button>

              <button
                type="button"
                aria-pressed={kind === "bug"}
                onClick={() => setKind("bug")}
                className={cn(
                  "inline-flex h-6 touch-manipulation items-center gap-1 rounded-md px-2 font-mono text-[11px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-cyan-500",
                  kind === "bug"
                    ? "bg-cyan-500/15 font-medium text-cyan-700 dark:bg-cyan-400/18 dark:text-cyan-300"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                )}
              >
                <Bug className="size-3" aria-hidden="true" />
                <span>{t("dock.feedbackBug")}</span>
              </button>
            </div>

            <PopoverFormButton
              loading={formState === "loading"}
              text={t("dock.feedbackSend")}
            />
          </div>
        </form>
      }
      successChild={
        <PopoverFormSuccess
          title={t("dock.feedbackSentTitle")}
          description={t("dock.feedbackSentDesc")}
        />
      }
    />
  )
}

export function WorkspaceDock() {
  const t = useT()
  const location = useLocation()
  const activeDownloads = useActiveCount()
  const panelOpen = useDownloadsStore((s) => s.panelOpen)
  const setPanelOpen = useDownloadsStore((s) => s.setPanelOpen)
  const hasOpenLocalMedia = useLocalMedia((s) => Boolean(s.source))
  const isExportingLocal = useLocalExport(
    (s) => exportActive(s.snapshot) || s.pending
  )

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3.5 z-30 flex justify-center px-3">
      <DockNav
        aria-label={t("dock.label")}
        className="pointer-events-auto"
      >
        <DockNavItem
          to="/"
          active={location.pathname === "/"}
          icon={<ArrowDownToLine className="size-4" />}
          label={t("dock.downloader")}
        />
        <DockNavItem
          to="/media"
          active={location.pathname === "/media"}
          statusDot={
            location.pathname !== "/media" &&
            (hasOpenLocalMedia || isExportingLocal)
          }
          icon={<SlidersHorizontal className="size-4" />}
          label={t("dock.formatter")}
        />

        <DockNavSeparator />

        <DockNavItem
          onClick={() => setPanelOpen(!panelOpen)}
          active={panelOpen}
          badge={activeDownloads}
          aria-expanded={panelOpen}
          data-downloads-toggle=""
          icon={<FolderDown className="size-4" />}
          label={t("dock.downloads")}
        />
        <DockNavItem
          to="/disclaimer"
          active={location.pathname === "/disclaimer"}
          icon={<Info className="size-4" />}
          label={t("dock.about")}
        />

        <DockNavSeparator />

        <DockNavSlot className="pl-0.5">
          <QuickFeedbackPopover />
        </DockNavSlot>
      </DockNav>
    </div>
  )
}
