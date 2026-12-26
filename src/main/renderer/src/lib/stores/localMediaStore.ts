import { create } from "zustand"
import { mediaApi } from "../api"
import { localizeCode } from "../i18n"
import { primaryVideo } from "../local-media-format"
import type { MediaSource } from "../local-media-types"
import { resetFormatSettingsForSource } from "./localExportStore"

// Session-only state, deliberately separate from URL/download stores and history.
export const useLocalMedia = create<{
  source: MediaSource | null
  busy: boolean
  error: string | null
  errorCode: string | null
  errorFallback: string | null
  position: number
}>(() => ({
  source: null,
  busy: false,
  error: null,
  errorCode: null,
  errorFallback: null,
  position: 0
}))

export function formatStoredError(
  error: string | null,
  errorCode?: string | null,
  errorFallback?: string | null
): string | null {
  if (!error) return null
  if (errorCode) {
    return localizeCode(`LOCAL_${errorCode}`, errorFallback || error)
  }
  return error
}

function extractError(error: unknown): {
  error: string
  errorCode: string | null
  errorFallback: string
} {
  const message = error instanceof Error ? error.message : String(error)
  const typed = error as { code?: string; rawMessage?: string } | null
  const code = typeof typed?.code === "string" ? typed.code : null
  const fallback = typeof typed?.rawMessage === "string" ? typed.rawMessage : message
  return { error: message, errorCode: code, errorFallback: fallback }
}

let revision = 0
let mediaNavigator: (() => void) | null = null

export function registerMediaNavigator(navigateFn: (() => void) | null) {
  mediaNavigator = navigateFn
}

export function navigateToMediaRoute() {
  if (mediaNavigator) {
    mediaNavigator()
  } else if (typeof window !== "undefined") {
    window.location.hash = "#/media"
  }
}

function adoptSource(source: MediaSource) {
  useLocalMedia.setState({
    source,
    position: 0,
    error: null,
    errorCode: null,
    errorFallback: null
  })
  resetFormatSettingsForSource(source, Boolean(primaryVideo(source)))
}

async function runOpen(opener: () => Promise<{ cancelled: boolean; source: MediaSource | null }>) {
  if (useLocalMedia.getState().busy) return false
  const current = ++revision
  useLocalMedia.setState({ busy: true, error: null, errorCode: null, errorFallback: null })
  try {
    const result = await opener()
    if (current !== revision || result.cancelled || !result.source) return false
    adoptSource(result.source)
    return true
  } catch (error) {
    if (current === revision) useLocalMedia.setState(extractError(error))
    return false
  } finally {
    if (current === revision) useLocalMedia.setState({ busy: false })
  }
}

export const localMediaActions = {
  open() {
    return runOpen(() => mediaApi.open())
  },
  openDroppedFile(file: File) {
    return runOpen(() => mediaApi.openDroppedFile(file))
  },
  openDownload(downloadId: string) {
    return runOpen(() => mediaApi.openDownload(downloadId))
  },
  async openDownloadAndNavigate(downloadId: string): Promise<{
    opened: boolean
    errorMessage: string | null
  }> {
    const opened = await runOpen(() => mediaApi.openDownload(downloadId))
    if (opened) {
      navigateToMediaRoute()
      return { opened: true, errorMessage: null }
    }
    const { error, errorCode, errorFallback } = useLocalMedia.getState()
    return {
      opened: false,
      errorMessage: formatStoredError(error, errorCode, errorFallback)
    }
  },
  async refresh() {
    const current = revision
    try {
      const state = await mediaApi.getState()
      if (current !== revision || useLocalMedia.getState().busy) return
      if (state.source?.sourceId !== useLocalMedia.getState().source?.sourceId) {
        if (state.source) adoptSource(state.source)
        else {
          useLocalMedia.setState({ source: null, position: 0 })
          resetFormatSettingsForSource(null, true)
        }
      }
    } catch (error) {
      if (current !== revision) return
      useLocalMedia.setState({ source: null, position: 0, ...extractError(error) })
      resetFormatSettingsForSource(null, true)
    }
  },
  cancelOpen() {
    if (useLocalMedia.getState().source) {
      revision += 1
      useLocalMedia.setState({ busy: false })
      return Promise.resolve()
    }
    return localMediaActions.close()
  },
  async close() {
    const current = ++revision
    useLocalMedia.setState({
      source: null,
      position: 0,
      error: null,
      errorCode: null,
      errorFallback: null,
      busy: true
    })
    resetFormatSettingsForSource(null, true)
    try {
      await mediaApi.close()
      if (current === revision) useLocalMedia.setState({ busy: false })
    } catch (error) {
      if (current === revision) useLocalMedia.setState({ ...extractError(error), busy: false })
    }
  },
  rememberPosition(sourceId: string, position: number) {
    if (useLocalMedia.getState().source?.sourceId === sourceId && Number.isFinite(position)) {
      useLocalMedia.setState({ position: Math.max(0, position) })
    }
  }
}
