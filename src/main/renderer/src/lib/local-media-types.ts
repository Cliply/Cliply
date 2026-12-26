// Stream indexes are FFprobe IDs, not array positions.
export interface MediaCapability {
  status: "available" | "unavailable" | "unchecked"
  reason: string | null
  message: string | null
}

export interface MediaStream {
  index: number
  type: string
  codec: string | null
  profile?: string | null
  duration: number | null
  startTime: number | null
  timeBase: string | null
  width: number | null
  height: number | null
  pixelFormat: string | null
  sampleRate: number | null
  channels: number | null
  channelLayout?: string | null
  bFrames?: number | null
  averageFrameRate: string | null
  realFrameRate?: string | null
  bitRate?: number | null
  language: string | null
  title: string | null
  disposition: Record<string, 0 | 1>
  rotation: number | null
  tags?: Record<string, string>
  colorTransfer?: string | null
  colorPrimaries?: string | null
  hasHdrMetadata?: boolean
}

export interface MediaSource {
  schemaVersion: 1
  sourceId: string
  filename: string
  bytes: number | null
  duration: number | null
  startTime: number | null
  bitRate?: number | null
  formatNames: string[]
  streams: MediaStream[]
  chapters?: { start: number | null; end: number | null; title: string | null }[]
  chapterCount: number
  capabilities: Record<
    "probe" | "nativePreview" | "convert" | "compress" | "audio" | "extractAudio" | "gif",
    MediaCapability
  >
  majorBrand?: string | null
  tags?: Record<string, string>
}

export interface MediaOpenResult {
  cancelled: boolean
  source: MediaSource | null
}

export interface MediaState {
  source: MediaSource | null
  busy: boolean
}

export interface MediaPreview {
  sourceId: string
  previewId: string
  url: string
  mime: string
  expiresAt: number
}

export interface EditRange {
  start: number
  end: number
}

export type ConvertPreset = "mp4" | "hevc" | "av1" | "webm" | "prores" | "mov" | "mkv"
export type CompressTargetMb = number | null
export type CompressQuality = "light" | "balanced" | "max"
export type AudioOutputFormat = "mp3" | "m4a" | "wav" | "flac" | "opus"
export type GifPreset = "crisp" | "compact" | "hd"
export type MaxResolutionHeight = 2160 | 1440 | 1080 | 720 | 480 | null
export type MaxFrameRate = 60 | 30 | 24 | null
export type FormatTab = "convert" | "compress" | "audio" | "gif"

export interface ConvertExportRequest {
  operation: "convert"
  sourceId: string
  preset: ConvertPreset
  trim?: EditRange | null
  maxHeight?: MaxResolutionHeight
  maxFps?: MaxFrameRate
  mute?: boolean
  preferHardware?: boolean
}

export interface CompressExportRequest {
  operation: "compress"
  sourceId: string
  targetMb: CompressTargetMb
  quality?: CompressQuality
  trim?: EditRange | null
  mute?: boolean
  preferHardware?: boolean
}

export interface AudioFormatExportRequest {
  operation: "audio" | "extractAudio"
  sourceId: string
  format?: AudioOutputFormat
  streamIndex?: number
  trim?: EditRange | null
}

export interface GifExportRequest {
  operation: "gif"
  sourceId: string
  preset: GifPreset
  trim?: EditRange | null
}

export type LocalExportRequest =
  | ConvertExportRequest
  | CompressExportRequest
  | AudioFormatExportRequest
  | GifExportRequest

export interface LocalExportPlan {
  planId: string
  sourceId: string
  operation: LocalExportRequest["operation"]
  preset?: string
  format?: string
  targetMb?: number | null
  container: string
  extension: string
  outputName: string
  duration: number
  trimmed: boolean
  trimStart: number
  trimEnd: number
  mode: string
  videoEncoder?: string
  outputWidth?: number | null
  outputHeight?: number | null
  estimatedBytes?: number | null
  lowBitrateWarning?: boolean
  expiresAt: number
}

export interface LocalExportJob {
  jobId: string
  sourceId?: string
  streamIndex?: number
  outputName: string | null
  operation?: LocalExportRequest["operation"]
  preset?: string | null
  targetMb?: number | null
  mode?: string | null
  trimmed?: boolean
  sourceBytes?: number | null
  outputBytes?: number | null
  etaSeconds?: number | null
  state:
    | "reserved"
    | "running"
    | "validating"
    | "publishing"
    | "stopping"
    | "completed"
    | "cancelled"
    | "failed"
    | "interrupted"
  progress: number
  error: string | null
  cleanupWarning?: boolean
}

export interface LocalExportState {
  revision: number
  preparing: boolean
  plan: LocalExportPlan | null
  job: LocalExportJob | null
  recoveryError: string | null
}
