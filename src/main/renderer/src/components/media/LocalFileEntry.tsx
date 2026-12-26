import { Button } from "@/components/ui/button"
import { FileDropPhysics } from "@/components/ui/file-drop-physics"
import { useT } from "@/lib/i18n"
import { exportActive, isOutboundDragging, useLocalExport } from "@/lib/stores/localExportStore"
import { formatStoredError, localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import { FolderOpen } from "lucide-react"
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

  const secondaryActions =
    source || busy ? (
      <>
        {source && (
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="h-7 touch-manipulation rounded-xl font-mono text-xs"
          >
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
            size="sm"
            className="h-7 touch-manipulation rounded-xl font-mono text-xs"
            onClick={() => void localMediaActions.cancelOpen()}
          >
            {t("media.cancel")}
          </Button>
        )}
      </>
    ) : null

  return (
    <FileDropPhysics
      compact
      className="mx-auto mt-4"
      buttonLabel={t("media.open")}
      busyLabel={t("media.opening")}
      dropActiveLabel={t("media.dropOverlay")}
      hint={t("media.dropHint")}
      busy={busy}
      disabled={exporting}
      shouldIgnoreDrag={isOutboundDragging}
      errorMessage={localizedError}
      actions={secondaryActions}
      onPick={async () => {
        if (await localMediaActions.open()) navigate("/media")
      }}
      onUpload={async (file, progress) => {
        progress(35)
        const ok = await localMediaActions.openDroppedFile(file)
        if (!ok) {
          const latest = useLocalMedia.getState()
          throw new Error(
            formatStoredError(latest.error, latest.errorCode, latest.errorFallback) ||
              t("media.empty")
          )
        }
        progress(100)
        navigate("/media")
      }}
    />
  )
}
