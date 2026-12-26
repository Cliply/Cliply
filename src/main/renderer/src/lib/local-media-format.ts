import type {
  CompressTargetMb,
  ConvertPreset,
  EditRange,
  MaxFrameRate,
  MaxResolutionHeight,
  MediaSource,
  MediaStream
} from "./local-media-types"

export function primaryVideo(source: MediaSource | null): MediaStream | null {
  return source?.streams.find((s) => s.type === "video" && !s.disposition?.attached_pic) ?? null
}

export function audioStreams(source: MediaSource | null): MediaStream[] {
  return source?.streams.filter((s) => s.type === "audio") ?? []
}

export function defaultAudioStream(source: MediaSource | null): MediaStream | null {
  const tracks = audioStreams(source)
  return tracks.find((s) => s.disposition?.default === 1) ?? tracks[0] ?? null
}

export function sourceDuration(source: MediaSource | null): number {
  if (source?.duration && Number.isFinite(source.duration) && source.duration > 0) {
    return source.duration
  }
  const trackDuration = audioStreams(source).find(
    (s) => s.duration && Number.isFinite(s.duration) && s.duration > 0
  )?.duration
  return trackDuration ?? 0
}

export function parseStreamFps(stream: MediaStream | null): number | null {
  const raw = stream?.averageFrameRate || stream?.realFrameRate
  if (!raw) return null
  const match = /^(\d+)\/([1-9]\d*)$/.exec(raw.trim())
  if (!match) return null
  const fps = Number(match[1]) / Number(match[2])
  return Number.isFinite(fps) && fps > 0 && fps <= 1000 ? fps : null
}

export function displaySize(stream: MediaStream | null): { width: number; height: number } | null {
  if (!stream?.width || !stream?.height || stream.width <= 0 || stream.height <= 0) return null
  const angle = Math.abs(Math.round(stream.rotation ?? 0)) % 360
  return angle === 90 || angle === 270
    ? { width: stream.height, height: stream.width }
    : { width: stream.width, height: stream.height }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "-"
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function formatClock(seconds: number | null | undefined, withTenths = true): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "0:00"
  const totalTenths = Math.round(seconds * 10)
  const whole = Math.floor(totalTenths / 10)
  const tenths = totalTenths % 10
  const hrs = Math.floor(whole / 3600)
  const mins = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  const base = hrs > 0
    ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${mins}:${String(secs).padStart(2, "0")}`
  return withTenths ? `${base}.${tenths}` : base
}

export function parseClockInput(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed)
    return Number.isFinite(val) && val >= 0 ? val : null
  }
  const parts = trimmed.split(":")
  if (parts.length < 2 || parts.length > 3) return null
  const last = Number(parts[parts.length - 1])
  const mins = Number(parts[parts.length - 2])
  const hrs = parts.length === 3 ? Number(parts[0]) : 0
  if (
    !Number.isFinite(last) || last < 0 || last >= 60 ||
    !Number.isInteger(mins) || mins < 0 || (parts.length === 3 && mins >= 60) ||
    !Number.isInteger(hrs) || hrs < 0
  ) {
    return null
  }
  return hrs * 3600 + mins * 60 + last
}

export function effectiveTrim(source: MediaSource | null, range: EditRange | null): {
  trimmed: boolean
  start: number
  end: number
  duration: number
} {
  const total = sourceDuration(source)
  if (!range || total <= 0) {
    return { trimmed: false, start: 0, end: total, duration: total }
  }
  const start = Math.max(0, Math.min(range.start, total))
  const end = Math.max(start, Math.min(range.end, total))
  const trimmed = start > 0.001 || Math.abs(end - total) > 0.05
  return {
    trimmed,
    start: trimmed ? start : 0,
    end: trimmed ? end : total,
    duration: Math.max(0, (trimmed ? end : total) - (trimmed ? start : 0))
  }
}

const AUDIO_COPY_CODECS_BY_CONTAINER: Record<string, ReadonlySet<string>> = {
  mp4: new Set(["aac", "mp3", "ac3", "eac3", "alac"]),
  mov: new Set([
    "aac", "mp3", "ac3", "eac3", "alac",
    "pcm_s16le", "pcm_s16be", "pcm_s24le", "pcm_s24be", "pcm_s32le", "pcm_f32le"
  ]),
  webm: new Set(["opus", "vorbis"])
}
const MKV_AUDIO_COPY_DENY = new Set(["pcm_bluray", "pcm_s8", "adpcm_ima_qt", "unknown"])

function canCopyAudioForConvert(preset: ConvertPreset, audio: MediaStream | null): boolean {
  if (!audio) return true
  if (preset === "prores") return false
  if (!audio.codec) return false
  const codec = audio.codec.toLowerCase()
  const container = preset === "webm" ? "webm" : preset === "mov" ? "mov" : preset === "mkv" ? "mkv" : "mp4"
  if (container === "mp4" && codec === "mp3" && audio.sampleRate != null && audio.sampleRate < 16000) {
    return false
  }
  if (container === "mkv") return !MKV_AUDIO_COPY_DENY.has(codec)
  return Boolean(AUDIO_COPY_CODECS_BY_CONTAINER[container]?.has(codec))
}

export function isSmartCopyConvert(
  source: MediaSource | null,
  preset: ConvertPreset,
  range: EditRange | null,
  maxHeight: MaxResolutionHeight,
  maxFps: MaxFrameRate,
  mute = false
): boolean {
  if (!source?.duration || !Number.isFinite(source.duration) || source.duration <= 0) return false
  const video = primaryVideo(source)
  if (!video?.codec) return false
  const trim = effectiveTrim(source, range)
  if (trim.trimmed) return false
  const dims = displaySize(video)
  if (maxHeight && dims && (dims.height > maxHeight || dims.width % 2 !== 0 || dims.height % 2 !== 0)) {
    return false
  }
  const fps = parseStreamFps(video)
  if (maxFps && (!fps || fps > maxFps + 0.5)) return false

  const audio = mute ? null : defaultAudioStream(source)
  if (!canCopyAudioForConvert(preset, audio)) return false

  const vc = video.codec.toLowerCase()
  if (preset === "mp4") {
    return vc === "h264" && (!video.pixelFormat || video.pixelFormat === "yuv420p") && !video.hasHdrMetadata
  }
  if (preset === "hevc") return vc === "hevc"
  if (preset === "av1") return vc === "av1"
  if (preset === "prores") return vc === "prores"
  if (preset === "webm") return false
  if (preset === "mov") return ["h264", "hevc", "prores", "mpeg4", "mjpeg"].includes(vc)
  if (preset === "mkv") return !["qtrle", "smc", "unknown"].includes(vc)
  return false
}

export const MIN_CUSTOM_TARGET_MB = 1
export const MAX_CUSTOM_TARGET_MB = 4096

export function computeCompressTargetBounds(
  source: MediaSource | null,
  range: EditRange | null,
  mute: boolean
): {
  minMb: number
  maxMb: number | null
  sourceBytes: number | null
  canTargetSize: boolean
} {
  if (!source) {
    return {
      minMb: MIN_CUSTOM_TARGET_MB,
      maxMb: null,
      sourceBytes: null,
      canTargetSize: true
    }
  }
  const trim = effectiveTrim(source, range)
  const totalDuration = sourceDuration(source)
  const hasAudio = !mute && audioStreams(source).length > 0
  // Minimum 2-pass FFmpeg floor: 100 kbps video + 64 kbps audio (when unmuted)
  // against 7600 kbit per decimal MB (8000 * 0.95 mux/VBV reserve).
  const minTotalKbps = 100 + (hasAudio ? 64 : 0)
  const minMb =
    trim.duration > 0
      ? Math.min(
          MAX_CUSTOM_TARGET_MB,
          Math.max(
            MIN_CUSTOM_TARGET_MB,
            Math.ceil((minTotalKbps * trim.duration) / 7600)
          )
        )
      : MIN_CUSTOM_TARGET_MB

  const rawBytes =
    source.bytes != null && Number.isFinite(source.bytes) && source.bytes > 0
      ? source.bytes
      : null
  const effectiveBytes =
    rawBytes != null && trim.trimmed && totalDuration > 0 && trim.duration > 0
      ? Math.round(rawBytes * Math.min(1, trim.duration / totalDuration))
      : rawBytes

  // Strictly smaller than the source's MiB size so target-size mode never inflates files.
  const maxMb =
    effectiveBytes != null
      ? Math.min(
          MAX_CUSTOM_TARGET_MB,
          Math.max(0, Math.ceil(effectiveBytes / (1024 * 1024)) - 1)
        )
      : null

  return {
    minMb,
    maxMb,
    sourceBytes: effectiveBytes,
    canTargetSize: maxMb == null || minMb <= maxMb
  }
}

export function estimateCompressionPreview(
  source: MediaSource | null,
  targetMb: CompressTargetMb,
  range: EditRange | null,
  mute: boolean
): {
  height: number
  fps: number
  videoKbps: number
  audioKbps: number
  estimatedBytes: number
  lowBitrate: boolean
} | null {
  if (!source || targetMb == null || !Number.isFinite(targetMb) || targetMb < MIN_CUSTOM_TARGET_MB) {
    return null
  }
  const video = primaryVideo(source)
  if (!video) return null
  const trim = effectiveTrim(source, range)
  if (trim.duration <= 0) return null
  const hasAudio = !mute && audioStreams(source).length > 0
  const usableKbps = Math.floor((targetMb * 8000 * 0.95) / trim.duration)
  const audioKbps = !hasAudio
    ? 0
    : usableKbps >= 2000
      ? 160
      : usableKbps >= 1000
        ? 128
        : usableKbps >= 500
          ? 96
          : 64
  const videoKbps = Math.max(100, usableKbps - audioKbps)
  let ladderHeight = 240
  let ladderFps = 24
  if (videoKbps >= 4500) {
    ladderHeight = 1080; ladderFps = 60
  } else if (videoKbps >= 2000) {
    ladderHeight = 720; ladderFps = 60
  } else if (videoKbps >= 1000) {
    ladderHeight = 540; ladderFps = 60
  } else if (videoKbps >= 450) {
    ladderHeight = 360; ladderFps = 30
  }
  const dims = displaySize(video)
  const height = dims ? Math.min(dims.height, ladderHeight) : ladderHeight
  const srcFps = parseStreamFps(video)
  const fps = srcFps ? Math.min(Math.round(srcFps), ladderFps) : ladderFps
  const estimatedBytes = Math.round(
    (((videoKbps + audioKbps) * 1000) / 8) * trim.duration * 1.03
  )
  return {
    height: Math.round(height / 2) * 2,
    fps,
    videoKbps,
    audioKbps,
    estimatedBytes,
    lowBitrate: videoKbps < 260
  }
}
