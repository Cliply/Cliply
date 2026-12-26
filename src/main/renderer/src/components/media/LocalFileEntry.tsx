import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { exportActive, isOutboundDragging, useLocalExport } from "@/lib/stores/localExportStore"
import { formatStoredError, localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { cn } from "@/lib/utils"
import { FolderOpen, Loader2, SlidersHorizontal } from "lucide-react"
import { useState, type DragEvent } from "react"
import { Link, useNavigate } from "react-router-dom"

export function LocalFileEntry() {
  const t = useT()
  const navigate = useNavigate()
  const busy = useLocalMedia((s) => s.busy)
  const exporting = useLocalExport((s) => exportActive(s.snapshot) || s.pending)
  const source = useLocalMedia((s) => s.source)
  const error = useLocalMedia((s) => s.error)
  const errorCode = useLocalMedia((s) => s.errorCode)
  const errorFallback = useLocalMedia((s) => s.errorFallback)
  const localizedError = formatStoredError(error, errorCode, errorFallback)
  const [dragging, setDragging] = useState(false)

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    if (isOutboundDragging()) return
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    if (busy || exporting) return
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    if (await localMediaActions.openDroppedFile(file)) navigate("/media")
  }

  return (
    <div
      onDragOver={(event) => {
        if (isOutboundDragging()) return
        if (!event.dataTransfer?.types?.includes("Files")) return
        event.preventDefault()
        event.dataTransfer.dropEffect = busy || exporting ? "none" : "copy"
        if (!busy && !exporting) setDragging(true)
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        setDragging(false)
      }}
      onDrop={(event) => void handleDrop(event)}
      className={cn(
        "mx-auto mt-4 flex max-w-xl flex-col items-center gap-2 rounded-2xl px-4 py-2.5 transition-colors duration-150",
        dragging && "bg-cyan-500/10 ring-2 ring-cyan-500/50"
      )}
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || exporting}
          onClick={async () => {
            if (await localMediaActions.open()) navigate("/media")
          }}
          className="touch-manipulation rounded-xl border-slate-300/70 bg-white/70 font-mono text-xs backdrop-blur-sm transition-[transform,border-color] duration-150 ease-snappy hover:border-cyan-400 active:scale-[0.97] motion-reduce:transition-none dark:border-slate-700/70 dark:bg-slate-800/60"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <SlidersHorizontal className="size-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          )}
          {t(busy ? "media.opening" : "media.open")}
        </Button>

        {source && (
          <Button variant="ghost" asChild className="touch-manipulation rounded-xl font-mono text-xs">
            <Link to="/media">
              <FolderOpen className="size-3.5" aria-hidden="true" />
              {t("media.return")}
            </Link>
          </Button>
        )}

        {busy && (
          <Button
            type="button"
            variant="ghost"
            className="touch-manipulation rounded-xl font-mono text-xs"
            onClick={() => void localMediaActions.cancelOpen()}
          >
            {t("media.cancel")}
          </Button>
        )}
      </div>
      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
        {t("media.dropHint")}
      </span>
      {localizedError && (
        <p role="alert" className="max-w-xl text-center text-xs text-red-600 dark:text-red-400">
          {localizedError}
        </p>
      )}
    </div>
  )
}
