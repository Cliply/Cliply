import { create } from "zustand"
import { mediaApi } from "../api"
import { defaultAudioStream, sourceDuration } from "../local-media-format"
import type {
  AudioOutputFormat,
  CompressQuality,
  CompressTargetMb,
  ConvertPreset,
  EditRange,
  FormatTab,
  GifPreset,
  LocalExportJob,
  LocalExportRequest,
  LocalExportState,
  MaxFrameRate,
  MaxResolutionHeight,
  MediaSource
} from "../local-media-types"

export interface LocalFormatStoreState {
  snapshot: LocalExportState
  pending: boolean
  error: string | null
  errorCode: string | null
  errorFallback: string | null
  dismissedJobId: string | null
  dismissRecovery: boolean
  outboundDragUntil: number
  loopPlayback: boolean
  tab: FormatTab
  trim: EditRange | null
  convertPreset: ConvertPreset
  maxHeight: MaxResolutionHeight
  maxFps: MaxFrameRate
  mute: boolean
  compressTargetMb: CompressTargetMb
  compressQuality: CompressQuality
  audioFormat: AudioOutputFormat
  audioStreamIndex: number | null
  gifPreset: GifPreset
}

const initialSettings = {
  tab: "convert" as FormatTab,
  trim: null as EditRange | null,
  convertPreset: "mp4" as ConvertPreset,
  maxHeight: null as MaxResolutionHeight,
  maxFps: null as MaxFrameRate,
  mute: false,
  compressTargetMb: null as CompressTargetMb,
  compressQuality: "balanced" as CompressQuality,
  audioFormat: "mp3" as AudioOutputFormat,
  audioStreamIndex: null as number | null,
  gifPreset: "crisp" as GifPreset
}

export const useLocalExport = create<LocalFormatStoreState>(() => ({
  snapshot: { revision: -1, preparing: false, plan: null, job: null, recoveryError: null },
  pending: false,
  error: null,
  errorCode: null,
  errorFallback: null,
  dismissedJobId: null,
  dismissRecovery: false,
  outboundDragUntil: 0,
  loopPlayback: false,
  ...initialSettings
}))

export function resetFormatSettingsForSource(source: MediaSource | null, hasVideo: boolean) {
  const firstAudio = defaultAudioStream(source)
  const total = sourceDuration(source)
  useLocalExport.setState({
    ...initialSettings,
    tab: hasVideo ? "convert" : "audio",
    trim: total > 0 ? { start: 0, end: total } : null,
    audioStreamIndex: firstAudio?.index ?? null,
    loopPlayback: false,
    error: null,
    errorCode: null,
    errorFallback: null
  })
}

export const exportActive = (state: LocalExportState) =>
  state.preparing ||
  Boolean(
    state.job &&
      ["reserved", "running", "validating", "publishing", "stopping"].includes(state.job.state)
  )

export function visibleExportJob(
  s: LocalFormatStoreState,
  sourceId?: string | null
): LocalExportJob | null {
  const job = s.snapshot.job
  if (!job) return null
  if (exportActive(s.snapshot)) return job
  if (s.dismissedJobId === job.jobId) return null
  if (sourceId && job.sourceId && job.sourceId !== sourceId) return null
  return job
}

export function hasVisibleExportStatus(
  s: LocalFormatStoreState,
  sourceId?: string | null
): boolean {
  const hasJob = Boolean(visibleExportJob(s, sourceId))
  const hasRecovery = Boolean(s.snapshot.recoveryError && !s.dismissRecovery)
  return Boolean(hasJob || hasRecovery || s.error)
}

export function isOutboundDragging(): boolean {
  return Date.now() < useLocalExport.getState().outboundDragUntil
}

export function acceptExport(state: LocalExportState) {
  const prev = useLocalExport.getState()
  if (state.revision > prev.snapshot.revision) {
    const newJob = state.job?.jobId && state.job.jobId !== prev.snapshot.job?.jobId
    useLocalExport.setState({
      snapshot: state,
      ...(newJob ? { dismissedJobId: null } : {}),
      ...(state.recoveryError && state.recoveryError !== prev.snapshot.recoveryError
        ? { dismissRecovery: false }
        : {})
    })
  }
}

function extractExportError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  const typed = error as { code?: string; rawMessage?: string } | null
  return {
    error: message,
    errorCode: typeof typed?.code === "string" ? typed.code : null,
    errorFallback: typeof typed?.rawMessage === "string" ? typed.rawMessage : message
  }
}

async function runAction(work: () => Promise<unknown>) {
  if (useLocalExport.getState().pending) return
  useLocalExport.setState({ pending: true, error: null, errorCode: null, errorFallback: null })
  try {
    await work()
  } catch (error) {
    useLocalExport.setState(extractExportError(error))
  } finally {
    useLocalExport.setState({ pending: false })
  }
}

export const localExportActions = {
  prepare: (request: LocalExportRequest) =>
    runAction(async () => {
      await mediaApi.prepareExport(request)
      acceptExport(await mediaApi.exportState())
    }),
  start: (planId: string) =>
    runAction(async () => {
      acceptExport(await mediaApi.startExport(planId))
    }),
  exportNow: (request: LocalExportRequest) =>
    runAction(async () => {
      const result = await mediaApi.exportNow(request)
      acceptExport(result.snapshot)
    }),
  cancel: (jobId: string) =>
    runAction(async () => {
      acceptExport(await mediaApi.cancelExport(jobId))
    }),
  reveal: async (jobId: string) => {
    useLocalExport.setState({ error: null, errorCode: null, errorFallback: null })
    try {
      await mediaApi.revealOutput(jobId)
    } catch (error) {
      useLocalExport.setState(extractExportError(error))
    }
  },
  dismissStatus: () => {
    const { snapshot } = useLocalExport.getState()
    if (exportActive(snapshot)) return
    useLocalExport.setState({
      dismissedJobId: snapshot.job?.jobId ?? null,
      dismissRecovery: true,
      error: null,
      errorCode: null,
      errorFallback: null
    })
  },
  drag: (jobId: string) => {
    useLocalExport.setState({ outboundDragUntil: Date.now() + 2500 })
    if (typeof window !== "undefined") {
      const clear = () => {
        window.removeEventListener("pointermove", onPointerMove)
        window.removeEventListener("pointerup", clear)
        window.removeEventListener("mouseup", clear)
        window.removeEventListener("drop", clear)
        window.removeEventListener("dragend", clear)
        window.removeEventListener("blur", clear)
        useLocalExport.setState({ outboundDragUntil: 0 })
      }
      const onPointerMove = (event: globalThis.PointerEvent) => {
        if (event.buttons === 0) clear()
      }
      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", clear, { once: true })
      window.addEventListener("mouseup", clear, { once: true })
      window.addEventListener("drop", clear, { once: true })
      window.addEventListener("dragend", clear, { once: true })
      window.addEventListener("blur", clear, { once: true })
    }
    mediaApi.dragOutput(jobId)
  }
}
