// Deterministic local media formatting, compression, audio extraction, and GIF
// planner synthesizing Frame (GPL-3.0-or-later), Shutter Encoder (GPL-3.0),
// Kap (MIT), and HandBrake's factual resolution/bitrate preset laws.

const { MediaError } = require("./errors")
const {
  PROBED_FORMAT_WHITELIST,
  CONTAINER_MUXERS,
  parseFrameRate,
  sourceFps,
  computeOutputDimensions,
  canCopyVideoStream,
  canCopyAudioStream,
  opusSafeChannels,
  primaryVideoStream,
  primaryAudioStream
} = require("./media-rules")
const {
  EMPTY_CAPABILITIES,
  selectVideoEncoder,
  selectAudioEncoder,
  isHardwareEncoder
} = require("./hw-accel")

const MIN_TRIM_SECONDS = 0.1
const MAX_GIF_SECONDS = 120

const CONVERT_PRESETS = Object.freeze({
  mp4: { container: "mp4", extension: "mp4", family: "h264", copyTargetCodec: "h264", suffix: "mp4" },
  hevc: { container: "mp4", extension: "mp4", family: "hevc", copyTargetCodec: "hevc", suffix: "hevc" },
  av1: { container: "mp4", extension: "mp4", family: "av1", copyTargetCodec: "av1", suffix: "av1" },
  webm: { container: "webm", extension: "webm", family: "vp9", copyTargetCodec: null, suffix: "webm" },
  prores: { container: "mov", extension: "mov", family: "prores", copyTargetCodec: "prores", suffix: "prores" },
  mov: { container: "mov", extension: "mov", family: "h264", copyTargetCodec: null, remuxPreferred: true, suffix: "mov" },
  mkv: { container: "mkv", extension: "mkv", family: "h264", copyTargetCodec: null, remuxPreferred: true, suffix: "mkv" }
})

const AUDIO_FORMATS = Object.freeze({
  mp3: { container: "mp3", extension: "mp3", family: "mp3", bitrate: "320k" },
  m4a: { container: "m4a", extension: "m4a", family: "aac", bitrate: "256k" },
  aac: { container: "aac", extension: "aac", family: "aac", bitrate: "256k" },
  wav: { container: "wav", extension: "wav", family: "pcm_s16le", bitrate: null },
  flac: { container: "flac", extension: "flac", family: "flac", bitrate: null },
  opus: { container: "opus", extension: "opus", family: "opus", bitrate: "160k" }
})

const GIF_PRESETS = Object.freeze({
  crisp: { maxHeight: 540, fps: 15, suffix: "gif" },
  compact: { maxHeight: 360, fps: 12, suffix: "gif" },
  hd: { maxHeight: 720, fps: 20, suffix: "gif" }
})

const COMPRESS_QUALITIES = Object.freeze({
  light: {
    maxHeight: 1080,
    maxFps: 60,
    crf: 23,
    vtQuality: 62,
    hwCq: 24,
    audioBitrate: "160k",
    maxSourceRatio: 0.82,
    suffix: "light"
  },
  balanced: {
    maxHeight: 1080,
    maxFps: 60,
    crf: 26,
    vtQuality: 54,
    hwCq: 27,
    audioBitrate: "128k",
    maxSourceRatio: 0.68,
    suffix: "compressed"
  },
  max: {
    maxHeight: 720,
    maxFps: 30,
    crf: 30,
    vtQuality: 42,
    hwCq: 31,
    audioBitrate: "96k",
    maxSourceRatio: 0.48,
    suffix: "compact"
  }
})

const ALLOWED_MAX_HEIGHTS = new Set([2160, 1440, 1080, 720, 540, 480, 360, 240])
const ALLOWED_MAX_FPS = new Set([60, 30, 24, 15, 12])
const MIN_TARGET_MB = 1
const MAX_TARGET_MB = 4096

const fmtTime = (seconds) => Number(seconds).toFixed(6)

function assertPlainRequest(request, allowedKeys) {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new MediaError("REQUEST_INVALID")
  }
  for (const key of Object.keys(request)) {
    if (!allowedKeys.has(key)) throw new MediaError("REQUEST_INVALID")
  }
}

function normalizeTrim(source, rawTrim) {
  const sourceDuration = source?.duration
  if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) {
    throw new MediaError("FORMAT_DURATION_UNKNOWN")
  }
  if (rawTrim == null) {
    return { trimmed: false, start: 0, end: sourceDuration, duration: sourceDuration }
  }
  if (typeof rawTrim !== "object" || Array.isArray(rawTrim)) {
    throw new MediaError("REQUEST_INVALID")
  }
  for (const key of Object.keys(rawTrim)) {
    if (key !== "start" && key !== "end") throw new MediaError("REQUEST_INVALID")
  }
  const start = rawTrim.start ?? 0
  const end = rawTrim.end ?? sourceDuration
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > sourceDuration + 0.05) {
    throw new MediaError("TRIM_RANGE")
  }
  const clampedEnd = Math.min(end, sourceDuration)
  if (clampedEnd - start < MIN_TRIM_SECONDS) {
    throw new MediaError("TRIM_RANGE")
  }
  const isFull = start <= 0.001 && Math.abs(clampedEnd - sourceDuration) <= 0.05
  return {
    trimmed: !isFull,
    start: isFull ? 0 : start,
    end: isFull ? sourceDuration : clampedEnd,
    duration: isFull ? sourceDuration : clampedEnd - start
  }
}

// HandBrake resolution-dependent constant-quality RF curve.
function resolutionCrf(family, height) {
  const h = height || 1080
  if (family === "hevc") {
    if (h >= 2160) return 25
    if (h >= 1080) return 23
    return 22
  }
  if (family === "av1" || family === "vp9") {
    if (h >= 2160) return 32
    if (h >= 1080) return 30
    return 28
  }
  if (h >= 2160) return 24
  if (h >= 1080) return 22
  if (h >= 720) return 21
  return 20
}

// Duration-aware target file size calculator (10 / 25 / 50 MB or custom 1..4096 MB).
// Safe under both decimal MB (10,000,000 B) and binary MiB (10,485,760 B) with a
// 5% container/VBV reserve. Pure function shared with UI estimation.
function estimateCompression(source, { targetMb = 25, trim = null, mute = false } = {}) {
  if (!source) throw new MediaError("SOURCE_UNKNOWN")
  if (
    !Number.isInteger(targetMb) ||
    targetMb < MIN_TARGET_MB ||
    targetMb > MAX_TARGET_MB
  ) {
    throw new MediaError("REQUEST_INVALID")
  }
  const video = primaryVideoStream(source)
  if (!video) throw new MediaError("VIDEO_REQUIRED")
  const audio = mute ? null : primaryAudioStream(source)
  const window = normalizeTrim(source, trim)

  // 8000 kbit per decimal MB * 0.95 mux/VBV safety margin = 7600 kbit per MB.
  const usableKbps = Math.floor((targetMb * 8000 * 0.95) / window.duration)
  let audioKbps = 0
  if (audio) {
    if (usableKbps >= 2000) audioKbps = 160
    else if (usableKbps >= 1000) audioKbps = 128
    else if (usableKbps >= 500) audioKbps = 96
    else audioKbps = 64
  }
  const videoKbps = Math.max(100, usableKbps - audioKbps)

  let ladderHeight = 240
  let ladderFps = 30
  let x264Preset = "slow"
  if (videoKbps >= 4500) {
    ladderHeight = 1080; ladderFps = 60; x264Preset = "medium"
  } else if (videoKbps >= 2000) {
    ladderHeight = 720; ladderFps = 60; x264Preset = "medium"
  } else if (videoKbps >= 1000) {
    ladderHeight = 540; ladderFps = 60; x264Preset = "fast"
  } else if (videoKbps >= 450) {
    ladderHeight = 360; ladderFps = 30; x264Preset = "fast"
  } else {
    ladderHeight = 240; ladderFps = 24; x264Preset = "fast"
  }

  const dims = computeOutputDimensions(video, ladderHeight, { even: true })
  const srcFps = sourceFps(video)
  const effectiveFps = srcFps ? Math.min(Math.round(srcFps), ladderFps) : ladderFps
  const totalKbps = videoKbps + audioKbps
  const estimatedBytes = Math.round(((totalKbps * 1000) / 8) * window.duration * 1.03)

  return {
    targetMb,
    duration: window.duration,
    videoKbps,
    maxrateKbps: Math.round(videoKbps * 1.2),
    bufsizeKbps: Math.round(videoKbps * 2.0),
    audioKbps,
    maxHeight: ladderHeight,
    outputWidth: dims?.width || null,
    outputHeight: dims?.height || ladderHeight,
    effectiveFps,
    x264Preset,
    estimatedBytes,
    lowBitrateWarning: videoKbps < 260
  }
}

function inputGuardFlags(source) {
  const mov = Array.isArray(source.formatNames) && source.formatNames.includes("mov")
  return [
    "-protocol_whitelist", "fd,file,pipe",
    "-format_whitelist", PROBED_FORMAT_WHITELIST,
    ...(mov ? ["-enable_drefs", "0", "-use_absolute_path", "0"] : [])
  ]
}

function seekPrefixArgs(window) {
  if (!window.trimmed || window.start <= 0) return []
  return ["-ss", fmtTime(window.start)]
}

function durationLimitArgs(window) {
  if (!window.trimmed) return []
  return ["-t", fmtTime(window.duration)]
}

function evenScaleExpr(maxHeight, forceEven) {
  if (Number.isFinite(maxHeight) && maxHeight > 0) {
    const h = Math.round(maxHeight)
    const hExpr = forceEven ? `max(2,trunc(min(ih,${h})/2)*2)` : `min(ih,${h})`
    return `scale=${forceEven ? -2 : -1}:'${hExpr}'`
  }
  return "scale='max(2,trunc(iw/2)*2)':'max(2,trunc(ih/2)*2)'"
}

function buildVideoFilter({ video, maxHeight, maxFps, forceEven, vaapi = false }) {
  const filters = []
  const srcFps = sourceFps(video)
  const nominalFps = parseFrameRate(video?.realFrameRate)
  if (
    Number.isFinite(maxFps) &&
    maxFps > 0 &&
    (!srcFps || srcFps > maxFps + 0.5 || (nominalFps && nominalFps > maxFps + 0.5))
  ) {
    filters.push(`fps=${maxFps}`)
  }
  const dims = computeOutputDimensions(video, maxHeight, { even: forceEven })
  if (Number.isFinite(maxHeight) && maxHeight > 0 && dims?.resized) {
    filters.push(evenScaleExpr(maxHeight, forceEven))
  } else if (forceEven) {
    filters.push(evenScaleExpr(null, true))
  }
  if (vaapi) filters.push("format=nv12,hwupload")
  return filters.length ? ["-vf", filters.join(",")] : []
}

function videoEncoderArgs(encoder, family, height, capabilities) {
  const crf = resolutionCrf(family, height)
  const vaapiDevice = capabilities?.vaapiDevice || "/dev/dri/renderD128"
  switch (encoder) {
    case "h264_videotoolbox":
      return ["-c:v", "h264_videotoolbox", "-q:v", "65", "-profile:v", "high", "-pix_fmt", "yuv420p", "-allow_sw", "1"]
    case "h264_nvenc":
      return ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", String(crf + 1), "-pix_fmt", "yuv420p"]
    case "h264_qsv":
      return ["-c:v", "h264_qsv", "-global_quality", String(crf + 1), "-pix_fmt", "nv12"]
    case "h264_amf":
      return ["-c:v", "h264_amf", "-rc", "cqp", "-qp_i", String(crf), "-qp_p", String(crf + 1), "-pix_fmt", "yuv420p"]
    case "h264_vaapi":
      return ["-vaapi_device", vaapiDevice, "-c:v", "h264_vaapi", "-global_quality", String(crf + 1)]
    case "libx264":
      return ["-c:v", "libx264", "-preset", "fast", "-crf", String(crf), "-profile:v", "high", "-pix_fmt", "yuv420p"]
    case "hevc_videotoolbox":
      return ["-c:v", "hevc_videotoolbox", "-q:v", "62", "-pix_fmt", "yuv420p", "-tag:v", "hvc1", "-allow_sw", "1"]
    case "hevc_nvenc":
      return ["-c:v", "hevc_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", String(crf + 2), "-pix_fmt", "yuv420p", "-tag:v", "hvc1"]
    case "hevc_qsv":
      return ["-c:v", "hevc_qsv", "-global_quality", String(crf + 1), "-tag:v", "hvc1"]
    case "hevc_amf":
      return ["-c:v", "hevc_amf", "-rc", "cqp", "-qp_i", String(crf), "-qp_p", String(crf + 1), "-tag:v", "hvc1"]
    case "hevc_vaapi":
      return ["-vaapi_device", vaapiDevice, "-c:v", "hevc_vaapi", "-global_quality", String(crf + 1), "-tag:v", "hvc1"]
    case "libx265":
      return ["-c:v", "libx265", "-preset", "medium", "-crf", String(crf), "-pix_fmt", "yuv420p", "-tag:v", "hvc1"]
    case "av1_nvenc":
      return ["-c:v", "av1_nvenc", "-preset", "p5", "-cq", String(crf), "-pix_fmt", "yuv420p"]
    case "libsvtav1":
      return ["-c:v", "libsvtav1", "-preset", "6", "-crf", String(crf), "-pix_fmt", "yuv420p10le"]
    case "libvpx-vp9":
      return ["-c:v", "libvpx-vp9", "-row-mt", "1", "-b:v", "0", "-crf", String(crf), "-speed", "4", "-pix_fmt", "yuv420p"]
    case "prores_videotoolbox":
      return ["-fps_mode", "cfr", "-c:v", "prores_videotoolbox", "-profile:v", "2", "-allow_sw", "1"]
    case "prores_ks":
      return [
        "-fps_mode", "cfr",
        "-c:v", "prores_ks", "-profile:v", "2", "-pix_fmt", "yuv422p10le",
        "-vendor", "apl0", "-metadata:s:v:0", "encoder=Apple ProRes 422"
      ]
    default:
      return ["-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p"]
  }
}

function audioEncoderArgs(container, audioStream, capabilities, { bitrate = null } = {}) {
  if (!audioStream) return ["-an"]
  if (container === "webm" || container === "opus") {
    return ["-c:a", "libopus", "-b:a", bitrate || "160k", "-ar", "48000", "-ac", String(opusSafeChannels(audioStream))]
  }
  if (container === "mov" && bitrate === "pcm") {
    return ["-c:a", "pcm_s16le", "-ar", "48000"]
  }
  if (container === "mp3") {
    return ["-c:a", "libmp3lame", "-b:a", bitrate || "320k", "-write_id3v2", "1"]
  }
  if (container === "wav") {
    return ["-c:a", "pcm_s16le", "-write_bext", "1"]
  }
  if (container === "flac") {
    return ["-c:a", "flac", "-compression_level", "5"]
  }
  const aacEncoder = selectAudioEncoder("aac", capabilities)
  const channels = Number.isFinite(audioStream.channels) && audioStream.channels === 1 ? "1" : "2"
  return ["-c:a", aacEncoder, "-b:a", bitrate || "160k", "-ar", "48000", "-ac", channels]
}

function containerTailFlags(container) {
  const muxer = CONTAINER_MUXERS[container]
  const extra = ["mp4", "mov", "m4a"].includes(container) ? ["-movflags", "+faststart"] : []
  return [...extra, "-progress", "pipe:2", "-nostats", "-f", muxer]
}

function outputTargetArgs(outputPath) {
  return outputPath ? ["-y", outputPath] : ["-fd", "1", "fd:"]
}

function planConvert(source, request, capabilities) {
  assertPlainRequest(request, new Set([
    "operation", "sourceId", "preset", "trim", "maxHeight", "maxFps", "mute", "preferHardware"
  ]))
  const presetKey = typeof request.preset === "string" ? request.preset : "mp4"
  const preset = CONVERT_PRESETS[presetKey]
  if (!preset) throw new MediaError("REQUEST_INVALID")
  if (request.maxHeight != null && !ALLOWED_MAX_HEIGHTS.has(request.maxHeight)) throw new MediaError("REQUEST_INVALID")
  if (request.maxFps != null && !ALLOWED_MAX_FPS.has(request.maxFps)) throw new MediaError("REQUEST_INVALID")
  if (request.mute != null && typeof request.mute !== "boolean") throw new MediaError("REQUEST_INVALID")
  if (request.preferHardware != null && typeof request.preferHardware !== "boolean") throw new MediaError("REQUEST_INVALID")

  const video = primaryVideoStream(source)
  if (!video) throw new MediaError("VIDEO_REQUIRED")
  const mute = Boolean(request.mute)
  const audio = mute ? null : primaryAudioStream(source)
  const window = normalizeTrim(source, request.trim)

  const dims = computeOutputDimensions(video, request.maxHeight || null, { even: true })
  const srcFps = sourceFps(video)
  const nominalFps = parseFrameRate(video.realFrameRate)
  // Guard ProRes CFR against VFR WebM/QuickTime nominal timebases (600-1000 fps).
  const proresSafeFps =
    presetKey === "prores" && !request.maxFps && ((nominalFps && nominalFps > 120) || !srcFps)
      ? Math.min(120, Math.max(1, Math.round(srcFps || 30)))
      : null
  const effectiveMaxFps = request.maxFps || proresSafeFps
  const fpsChanged = Boolean(request.maxFps && (!srcFps || srcFps > request.maxFps + 0.5))
  const sizeChanged = Boolean(request.maxHeight && dims?.resized)

  // Smart Copy fast-path: copy video whenever dimensions/FPS are untouched,
  // trim is full-file (or explicit remux container), and source codec fits target.
  const canCopyVideo = !sizeChanged && !fpsChanged && !window.trimmed &&
    canCopyVideoStream(preset.container, video, {
      targetCodec: preset.remuxPreferred ? null : preset.copyTargetCodec
    })
  const canCopyAudio = Boolean(
    audio &&
    presetKey !== "prores" &&
    (!window.trimmed || canCopyVideo) &&
    canCopyAudioStream(preset.container, audio)
  )

  const preferHardware = request.preferHardware !== false
  const chosenEncoder = canCopyVideo
    ? "copy"
    : selectVideoEncoder(preset.family, capabilities, { preferHardware })
  const softwareEncoder = canCopyVideo
    ? "copy"
    : selectVideoEncoder(preset.family, EMPTY_CAPABILITIES, { preferHardware: false })

  const buildPassArgs = (encoder, outputPath) => {
    const copyingVideo = encoder === "copy"
    const vf = copyingVideo
      ? []
      : buildVideoFilter({
        video,
        maxHeight: request.maxHeight,
        maxFps: effectiveMaxFps,
        forceEven: true,
        vaapi: encoder.endsWith("_vaapi")
      })

    const vArgs = copyingVideo
      ? ["-c:v", "copy", ...(video.codec === "hevc" && ["mp4", "mov"].includes(preset.container) ? ["-tag:v", "hvc1"] : [])]
      : videoEncoderArgs(encoder, preset.family, dims?.height, capabilities)

    const aArgs = !audio
      ? ["-an"]
      : canCopyAudio && (copyingVideo || !window.trimmed)
        ? ["-c:a", "copy"]
        : audioEncoderArgs(
          preset.container,
          audio,
          encoder === softwareEncoder && isHardwareEncoder(chosenEncoder) ? EMPTY_CAPABILITIES : capabilities,
          { bitrate: presetKey === "prores" ? "pcm" : "192k" }
        )

    return [
      "-hide_banner", "-nostdin",
      ...seekPrefixArgs(window),
      ...inputGuardFlags(source), "-fd", "0", "-i", "fd:",
      ...durationLimitArgs(window),
      "-map", `0:${video.index}`,
      ...(audio ? ["-map", `0:${audio.index}`] : []),
      ...vf,
      ...vArgs,
      ...aArgs,
      "-map_metadata", "0", "-map_chapters", "-1",
      ...containerTailFlags(preset.container),
      ...outputTargetArgs(outputPath)
    ]
  }

  const mode = canCopyVideo && (!audio || canCopyAudio)
    ? "copy"
    : canCopyVideo
      ? "smart-audio"
      : isHardwareEncoder(chosenEncoder)
        ? "hardware"
        : "software"

  return {
    operation: "convert",
    preset: presetKey,
    sourceId: source.sourceId,
    container: preset.container,
    extension: preset.extension,
    suffix: mute && presetKey === "mp4" && canCopyVideo ? "muted" : preset.suffix,
    duration: window.duration,
    trimmed: window.trimmed,
    muted: mute,
    trimStart: window.start,
    trimEnd: window.end,
    expectVideo: true,
    expectAudio: Boolean(audio),
    mode,
    videoEncoder: chosenEncoder,
    outputWidth: dims?.width || video.width || null,
    outputHeight: dims?.height || video.height || null,
    buildPasses: ({ outputPath } = {}) => [{ args: buildPassArgs(chosenEncoder, outputPath), writesOutput: true, weight: 1 }],
    buildFallbackPasses: isHardwareEncoder(chosenEncoder)
      ? ({ outputPath } = {}) => [{ args: buildPassArgs(softwareEncoder, outputPath), writesOutput: true, weight: 1 }]
      : null
  }
}

function planCompress(source, request, capabilities) {
  assertPlainRequest(request, new Set([
    "operation", "sourceId", "targetMb", "quality", "trim", "mute", "preferHardware"
  ]))
  if (request.mute != null && typeof request.mute !== "boolean") throw new MediaError("REQUEST_INVALID")
  if (request.preferHardware != null && typeof request.preferHardware !== "boolean") throw new MediaError("REQUEST_INVALID")
  const qualityKey = request.quality == null ? "balanced" : request.quality
  if (typeof qualityKey !== "string" || !Object.hasOwn(COMPRESS_QUALITIES, qualityKey)) {
    throw new MediaError("REQUEST_INVALID")
  }

  const video = primaryVideoStream(source)
  if (!video) throw new MediaError("VIDEO_REQUIRED")
  const mute = Boolean(request.mute)
  const audio = mute ? null : primaryAudioStream(source)
  const window = normalizeTrim(source, request.trim)

  // Single-pass constant-quality GPU/CPU compression (light / balanced / max) when targetMb is null/omitted.
  if (request.targetMb == null) {
    const tier = COMPRESS_QUALITIES[qualityKey]
    const dims = computeOutputDimensions(video, tier.maxHeight, { even: true })
    const preferHardware = request.preferHardware !== false
    const hwEncoder = selectVideoEncoder("h264", capabilities, { preferHardware })

    // Cap peak bitrate below source bitrate when source bytes & duration are known
    // so constant-quality re-encodes never inflate already-compressed low-bitrate clips.
    const totalDuration = source?.duration
    const hasSourceRate =
      Number.isFinite(source?.bytes) &&
      source.bytes > 0 &&
      Number.isFinite(totalDuration) &&
      totalDuration > 0
    const sourceTotalKbps = hasSourceRate
      ? Math.floor((source.bytes * 8) / (totalDuration * 1000))
      : null
    const audioCapKbps = audio ? parseInt(tier.audioBitrate, 10) : 0
    const capVideoKbps =
      sourceTotalKbps != null
        ? Math.max(120, Math.floor(sourceTotalKbps * tier.maxSourceRatio) - audioCapKbps)
        : null
    const vbvCapArgs =
      capVideoKbps != null
        ? ["-maxrate", `${capVideoKbps}k`, "-bufsize", `${capVideoKbps * 2}k`]
        : []

    const buildQualityPass = (encoder, outputPath) => {
      const vArgs = encoder === "h264_videotoolbox"
        ? ["-c:v", "h264_videotoolbox", "-q:v", String(tier.vtQuality), ...vbvCapArgs, "-profile:v", "high", "-pix_fmt", "yuv420p", "-allow_sw", "1"]
        : encoder === "h264_nvenc"
          ? ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", String(tier.hwCq), ...vbvCapArgs, "-pix_fmt", "yuv420p"]
          : encoder === "h264_qsv"
            ? ["-c:v", "h264_qsv", "-global_quality", String(tier.hwCq), "-pix_fmt", "nv12"]
            : encoder === "h264_amf"
              ? ["-c:v", "h264_amf", "-rc", "cqp", "-qp_i", String(tier.crf), "-qp_p", String(tier.hwCq), "-pix_fmt", "yuv420p"]
              : encoder === "h264_vaapi"
                ? ["-vaapi_device", capabilities?.vaapiDevice || "/dev/dri/renderD128", "-c:v", "h264_vaapi", "-global_quality", String(tier.hwCq)]
                : ["-c:v", "libx264", "-preset", "medium", "-crf", String(tier.crf), ...vbvCapArgs, "-profile:v", "high", "-pix_fmt", "yuv420p"]
      const audioCaps = encoder === "libx264" && isHardwareEncoder(hwEncoder) ? EMPTY_CAPABILITIES : capabilities
      return [
        "-hide_banner", "-nostdin",
        ...seekPrefixArgs(window),
        ...inputGuardFlags(source), "-fd", "0", "-i", "fd:",
        ...durationLimitArgs(window),
        "-map", `0:${video.index}`,
        ...(audio ? ["-map", `0:${audio.index}`] : []),
        ...buildVideoFilter({
          video,
          maxHeight: tier.maxHeight,
          maxFps: tier.maxFps,
          forceEven: true,
          vaapi: encoder.endsWith("_vaapi")
        }),
        ...vArgs,
        ...(audio ? audioEncoderArgs("mp4", audio, audioCaps, { bitrate: tier.audioBitrate }) : ["-an"]),
        "-map_metadata", "0", "-map_chapters", "-1",
        ...containerTailFlags("mp4"),
        ...outputTargetArgs(outputPath)
      ]
    }
    return {
      operation: "compress",
      quality: qualityKey,
      targetMb: null,
      sourceId: source.sourceId,
      container: "mp4",
      extension: "mp4",
      suffix: tier.suffix,
      duration: window.duration,
      trimmed: window.trimmed,
      muted: mute,
      trimStart: window.start,
      trimEnd: window.end,
      expectVideo: true,
      expectAudio: Boolean(audio),
      mode: isHardwareEncoder(hwEncoder) ? "hardware" : "software",
      videoEncoder: hwEncoder,
      outputWidth: dims?.width || video.width || null,
      outputHeight: dims?.height || video.height || null,
      estimatedBytes: null,
      buildPasses: ({ outputPath } = {}) => [{ args: buildQualityPass(hwEncoder, outputPath), writesOutput: true, weight: 1 }],
      buildFallbackPasses: isHardwareEncoder(hwEncoder)
        ? ({ outputPath } = {}) => [{ args: buildQualityPass("libx264", outputPath), writesOutput: true, weight: 1 }]
        : null
    }
  }

  const budget = estimateCompression(source, { targetMb: request.targetMb, trim: request.trim, mute })
  const vf = buildVideoFilter({
    video,
    maxHeight: budget.maxHeight,
    maxFps: budget.effectiveFps,
    forceEven: true
  })
  const rateArgs = [
    "-c:v", "libx264",
    "-preset", budget.x264Preset,
    "-b:v", `${budget.videoKbps}k`,
    "-maxrate", `${budget.maxrateKbps}k`,
    "-bufsize", `${budget.bufsizeKbps}k`,
    "-x264-params", "qcomp=0.5:aq-mode=2:aq-strength=0.8",
    "-profile:v", "high",
    "-pix_fmt", "yuv420p"
  ]

  return {
    operation: "compress",
    targetMb: budget.targetMb,
    sourceId: source.sourceId,
    container: "mp4",
    extension: "mp4",
    suffix: `${budget.targetMb}mb`,
    duration: window.duration,
    trimmed: window.trimmed,
    muted: mute,
    trimStart: window.start,
    trimEnd: window.end,
    expectVideo: true,
    expectAudio: Boolean(audio),
    mode: "two-pass",
    videoEncoder: "libx264",
    outputWidth: budget.outputWidth,
    outputHeight: budget.outputHeight,
    videoKbps: budget.videoKbps,
    audioKbps: budget.audioKbps,
    estimatedBytes: budget.estimatedBytes,
    lowBitrateWarning: budget.lowBitrateWarning,
    buildPasses: ({ passLogPrefix, outputPath } = {}) => {
      if (!passLogPrefix) throw new MediaError("OUTPUT_PATH")
      const commonInput = [
        "-hide_banner", "-nostdin",
        ...seekPrefixArgs(window),
        ...inputGuardFlags(source), "-fd", "0", "-i", "fd:",
        ...durationLimitArgs(window)
      ]
      return [
        {
          writesOutput: false,
          weight: 0.45,
          args: [
            ...commonInput,
            "-map", `0:${video.index}`,
            ...vf,
            ...rateArgs,
            "-pass", "1", "-passlogfile", passLogPrefix,
            "-an",
            "-progress", "pipe:2", "-nostats", "-f", "null", "-"
          ]
        },
        {
          writesOutput: true,
          weight: 0.55,
          args: [
            ...commonInput,
            "-map", `0:${video.index}`,
            ...(audio ? ["-map", `0:${audio.index}`] : []),
            ...vf,
            ...rateArgs,
            "-pass", "2", "-passlogfile", passLogPrefix,
            ...(audio ? audioEncoderArgs("mp4", audio, capabilities, { bitrate: `${budget.audioKbps}k` }) : ["-an"]),
            "-map_metadata", "0", "-map_chapters", "-1",
            ...containerTailFlags("mp4"),
            ...outputTargetArgs(outputPath)
          ]
        }
      ]
    },
    buildFallbackPasses: null
  }
}

function planAudioExport(source, request, capabilities) {
  assertPlainRequest(request, new Set([
    "operation", "sourceId", "format", "streamIndex", "trim"
  ]))
  const audio = primaryAudioStream(source, request.streamIndex)
  if (!audio) throw new MediaError("AUDIO_UNSUPPORTED")

  // Default format: preserve compatible codec when operation === "extractAudio"
  // and no target format is specified, otherwise default to mp3.
  let formatKey = typeof request.format === "string" ? request.format.toLowerCase() : null
  if (!formatKey) {
    if (request.operation === "extractAudio") {
      if (audio.codec === "pcm_s16le") formatKey = "wav"
      else if (audio.codec === "mp3") formatKey = "mp3"
      else if (audio.codec === "flac") formatKey = "flac"
      else if (audio.codec === "aac") formatKey = "m4a"
      else formatKey = "mp3"
    } else {
      formatKey = "mp3"
    }
  }
  const spec = AUDIO_FORMATS[formatKey]
  if (!spec) throw new MediaError("REQUEST_INVALID")

  const hasContainerDuration = Number.isFinite(source.duration) && source.duration > 0
  const hasTrackDuration = Number.isFinite(audio.duration) && audio.duration > 0
  const durationSource = hasContainerDuration
    ? source
    : { ...source, duration: audio.duration }
  const window = normalizeTrim(durationSource, request.trim)
  const expectedDuration = !window.trimmed && hasTrackDuration
    ? audio.duration
    : hasTrackDuration && window.end > audio.duration
      ? Math.max(MIN_TRIM_SECONDS, audio.duration - window.start)
      : window.duration
  const canCopy = !window.trimmed && canCopyAudioStream(spec.container, audio)

  return {
    operation: request.operation,
    format: formatKey,
    sourceId: source.sourceId,
    streamIndex: audio.index,
    codec: canCopy ? audio.codec : selectAudioEncoder(spec.family, capabilities),
    language: audio.language || null,
    title: audio.title || null,
    container: spec.container,
    extension: spec.extension,
    suffix: formatKey === "m4a" || formatKey === "mp3" ? "audio" : formatKey,
    duration: expectedDuration,
    trimmed: window.trimmed,
    muted: false,
    trimStart: window.start,
    trimEnd: window.end,
    expectVideo: false,
    expectAudio: true,
    mode: canCopy ? "copy" : "software",
    buildPasses: ({ outputPath } = {}) => [{
      writesOutput: true,
      weight: 1,
      args: [
        "-hide_banner", "-nostdin",
        ...seekPrefixArgs(window),
        ...inputGuardFlags(source), "-fd", "0", "-i", "fd:",
        ...durationLimitArgs(window),
        "-vn", "-map", `0:${audio.index}`,
        ...(canCopy ? ["-c:a", "copy"] : audioEncoderArgs(spec.container, audio, capabilities, { bitrate: spec.bitrate })),
        ...containerTailFlags(spec.container),
        ...outputTargetArgs(outputPath)
      ]
    }],
    buildFallbackPasses: null
  }
}

function planGif(source, request) {
  assertPlainRequest(request, new Set(["operation", "sourceId", "preset", "trim"]))
  const presetKey = typeof request.preset === "string" ? request.preset : "crisp"
  const preset = GIF_PRESETS[presetKey]
  if (!preset) throw new MediaError("REQUEST_INVALID")

  const video = primaryVideoStream(source)
  if (!video) throw new MediaError("VIDEO_REQUIRED")
  const window = normalizeTrim(source, request.trim)
  if (window.duration > MAX_GIF_SECONDS) {
    throw new MediaError("GIF_TOO_LONG")
  }

  const srcFps = sourceFps(video)
  const targetFps = srcFps ? Math.min(Math.max(1, Math.round(srcFps)), preset.fps) : preset.fps
  const filterGraph = `[0:${video.index}]fps=${targetFps},scale=-1:'min(ih,${preset.maxHeight})':flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a[out]`

  return {
    operation: "gif",
    preset: presetKey,
    sourceId: source.sourceId,
    container: "gif",
    extension: "gif",
    suffix: "clip",
    duration: window.duration,
    trimmed: window.trimmed,
    muted: false,
    trimStart: window.start,
    trimEnd: window.end,
    expectVideo: true,
    expectAudio: false,
    mode: "palette",
    videoEncoder: "gif",
    buildPasses: ({ outputPath } = {}) => [{
      writesOutput: true,
      weight: 1,
      args: [
        "-hide_banner", "-nostdin",
        ...seekPrefixArgs(window),
        ...inputGuardFlags(source), "-fd", "0", "-i", "fd:",
        ...durationLimitArgs(window),
        "-filter_complex", filterGraph,
        "-map", "[out]",
        "-loop", "0", "-an",
        ...containerTailFlags("gif"),
        ...outputTargetArgs(outputPath)
      ]
    }],
    buildFallbackPasses: null
  }
}

function planExport(source, request, capabilities = EMPTY_CAPABILITIES) {
  if (!source) throw new MediaError("SOURCE_UNKNOWN")
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new MediaError("REQUEST_INVALID")
  }
  if (request.sourceId !== source.sourceId) {
    throw new MediaError("SOURCE_UNKNOWN")
  }
  switch (request.operation) {
    case "convert":
      return planConvert(source, request, capabilities)
    case "compress":
      return planCompress(source, request, capabilities)
    case "audio":
    case "extractAudio":
      return planAudioExport(source, request, capabilities)
    case "gif":
      return planGif(source, request)
    default:
      throw new MediaError("REQUEST_INVALID")
  }
}

function validateOutput(plan, metadata, bytes) {
  const fail = () => { throw new MediaError("OUTPUT_INVALID") }
  if (!Number.isFinite(bytes) || bytes <= 0 || !metadata || !Array.isArray(metadata.streams) || metadata.streams.length === 0) {
    fail()
  }
  const hasVideo = metadata.streams.some((s) => s.type === "video" && !s.disposition?.attached_pic)
  const hasAudio = metadata.streams.some((s) => s.type === "audio")

  if (plan.expectVideo && !hasVideo) fail()
  if (!plan.expectVideo && hasVideo) fail()
  if (plan.expectAudio && !hasAudio) fail()
  if (!plan.expectAudio && hasAudio) fail()

  const expectedFormats = {
    mp4: ["mov", "mp4"],
    mov: ["mov"],
    mkv: ["matroska"],
    webm: ["webm", "matroska"],
    gif: ["gif"],
    mp3: ["mp3"],
    m4a: ["mov", "mp4", "m4a"],
    aac: ["aac"],
    wav: ["wav"],
    flac: ["flac"],
    opus: ["ogg", "opus"]
  }[plan.container] || [plan.container]

  if (!expectedFormats.some((fmt) => metadata.formatNames.includes(fmt))) fail()

  const streamDuration = metadata.streams.find((s) => Number.isFinite(s.duration) && s.duration > 0)?.duration
  const duration = Number.isFinite(metadata.duration) && metadata.duration > 0 ? metadata.duration : streamDuration
  // Short GIFs and headerless VBR ADTS .aac streams (where FFprobe extrapolates
  // duration from initial bitrate) skip strict 6% duration matching.
  if (plan.container !== "gif") {
    if (!Number.isFinite(duration) || duration <= 0) fail()
    if (plan.container !== "aac") {
      const tolerance = Math.max(0.6, plan.duration * 0.06)
      if (Math.abs(duration - plan.duration) > tolerance) fail()
    }
  }
}

module.exports = {
  CONVERT_PRESETS,
  AUDIO_FORMATS,
  GIF_PRESETS,
  COMPRESS_QUALITIES,
  MAX_GIF_SECONDS,
  MIN_TARGET_MB,
  MAX_TARGET_MB,
  normalizeTrim,
  resolutionCrf,
  estimateCompression,
  planExport,
  validateOutput
}
