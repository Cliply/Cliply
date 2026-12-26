// Declarative container, stream-copy, and geometry rules adapted from Frame
// (GPL-3.0-or-later) and Kap (MIT) for Cliply's bundled FFmpeg 8.1 runtime.

const PROBED_FORMAT_WHITELIST = "mov,matroska,webm,wav,mp3,aac,flac,ogg,avi,mpegts,mpeg,gif"

const AUDIO_ONLY_CONTAINERS = new Set(["mp3", "m4a", "aac", "wav", "flac", "opus"])
const VIDEO_ONLY_CONTAINERS = new Set(["gif"])

// Player-safe stream-copy codec matrices. Notably, Opus/Vorbis/FLAC are
// excluded from MP4 stream-copy even though FFmpeg's mp4 muxer accepts Opus:
// copying Opus into .mp4 exits 0 yet plays silent in QuickTime, iOS, Windows
// Media Player, and X/Twitter. Those tracks auto-transcode to AAC instead.
const VIDEO_COPY_CODECS = {
  mp4: new Set(["h264", "hevc", "av1", "mpeg4"]),
  mov: new Set(["h264", "hevc", "prores", "mpeg4", "mjpeg"]),
  webm: new Set(["vp8", "vp9", "av1"]),
  gif: new Set(["gif"])
}

// Frame media_rules.rs: qtrle loses pixel depth and smc loses palette in MKV.
const MKV_VIDEO_COPY_DENY = new Set(["qtrle", "smc", "unknown"])

const AUDIO_COPY_CODECS = {
  mp4: new Set(["aac", "mp3", "ac3", "eac3", "alac"]),
  mov: new Set([
    "aac", "mp3", "ac3", "eac3", "alac",
    "pcm_s16le", "pcm_s16be", "pcm_s24le", "pcm_s24be", "pcm_s32le", "pcm_f32le"
  ]),
  webm: new Set(["opus", "vorbis"]),
  mp3: new Set(["mp3"]),
  m4a: new Set(["aac", "alac"]),
  aac: new Set(["aac"]),
  wav: new Set(["pcm_s16le", "pcm_s24le", "pcm_s32le", "pcm_f32le", "pcm_u8"]),
  flac: new Set(["flac"]),
  opus: new Set(["opus"])
}

const MKV_AUDIO_COPY_DENY = new Set(["pcm_bluray", "pcm_s8", "adpcm_ima_qt", "unknown"])

const CONTAINER_MUXERS = {
  mp4: "mp4",
  mov: "mov",
  mkv: "matroska",
  webm: "webm",
  gif: "gif",
  mp3: "mp3",
  m4a: "ipod",
  aac: "adts",
  wav: "wav",
  flac: "flac",
  opus: "opus"
}

function makeEven(value) {
  const rounded = Math.round(Number(value) / 2) * 2
  return Number.isFinite(rounded) && rounded >= 2 ? rounded : 2
}

function parseFrameRate(rational) {
  if (typeof rational !== "string") return null
  const match = /^(\d+)\/([1-9]\d*)$/.exec(rational.trim())
  if (!match) return null
  const fps = Number(match[1]) / Number(match[2])
  return Number.isFinite(fps) && fps > 0 && fps <= 1000 ? fps : null
}

function sourceFps(videoStream) {
  if (!videoStream) return null
  return parseFrameRate(videoStream.averageFrameRate) || parseFrameRate(videoStream.realFrameRate)
}

function displayDimensions(videoStream) {
  if (!videoStream || !Number.isFinite(videoStream.width) || !Number.isFinite(videoStream.height)) return null
  if (videoStream.width <= 0 || videoStream.height <= 0) return null
  const angle = Math.abs(Math.round(videoStream.rotation || 0)) % 360
  const swapped = angle === 90 || angle === 270
  return {
    width: swapped ? videoStream.height : videoStream.width,
    height: swapped ? videoStream.width : videoStream.height
  }
}

// Aspect-locked downscale (Kap + Frame pattern): never upscales above source,
// and ensures even dimensions when required by 4:2:0 video encoders.
function computeOutputDimensions(videoStream, maxHeight, { even = true } = {}) {
  const dims = displayDimensions(videoStream)
  if (!dims) return null
  let { width, height } = dims
  if (Number.isFinite(maxHeight) && maxHeight > 0 && height > maxHeight) {
    const scale = maxHeight / height
    height = Math.round(maxHeight)
    width = Math.max(2, Math.round(width * scale))
  }
  if (even) {
    width = makeEven(width)
    height = makeEven(height)
  }
  return {
    width,
    height,
    resized: width !== dims.width || height !== dims.height
  }
}

function canCopyVideoStream(container, stream, { targetCodec = null } = {}) {
  if (!stream || stream.type !== "video" || !stream.codec) return false
  const codec = stream.codec.toLowerCase()
  const target = container.toLowerCase()
  if (targetCodec && codec !== targetCodec.toLowerCase()) return false
  if (targetCodec === "h264") {
    // Universal H.264 mode guarantees 8-bit yuv420p SDR playback everywhere.
    if (stream.pixelFormat && stream.pixelFormat !== "yuv420p") return false
    if (stream.hasHdrMetadata) return false
  }
  if (target === "mkv") return !MKV_VIDEO_COPY_DENY.has(codec)
  return Boolean(VIDEO_COPY_CODECS[target]?.has(codec))
}

function canCopyAudioStream(container, stream) {
  if (!stream || stream.type !== "audio" || !stream.codec) return false
  const codec = stream.codec.toLowerCase()
  const target = container.toLowerCase()
  // Frame audio_rules.rs: MP4 muxing rejects MP3 below 16 kHz without resampling.
  if (target === "mp4" && codec === "mp3" && Number.isFinite(stream.sampleRate) && stream.sampleRate < 16000) {
    return false
  }
  if (target === "mkv") return !MKV_AUDIO_COPY_DENY.has(codec)
  return Boolean(AUDIO_COPY_CODECS[target]?.has(codec))
}

// Frame audio_rules.rs: libopus CLI rejects raw 2.1 (3ch) and 4.0 (4ch) layouts
// and >8ch tracks unless downmixed to stereo.
function opusSafeChannels(stream) {
  const ch = stream?.channels
  if (!Number.isFinite(ch) || ch <= 0) return 2
  if (ch === 1 || ch === 2) return ch
  return 2
}

function primaryVideoStream(source) {
  return (source?.streams || []).find((s) => s.type === "video" && !s.disposition?.attached_pic) || null
}

function primaryAudioStream(source, requestedIndex) {
  const tracks = (source?.streams || []).filter((s) => s.type === "audio")
  if (Number.isSafeInteger(requestedIndex)) {
    return tracks.find((s) => s.index === requestedIndex) || null
  }
  return tracks.find((s) => s.disposition?.default === 1) || tracks[0] || null
}

module.exports = {
  PROBED_FORMAT_WHITELIST,
  AUDIO_ONLY_CONTAINERS,
  VIDEO_ONLY_CONTAINERS,
  CONTAINER_MUXERS,
  makeEven,
  parseFrameRate,
  sourceFps,
  displayDimensions,
  computeOutputDimensions,
  canCopyVideoStream,
  canCopyAudioStream,
  opusSafeChannels,
  primaryVideoStream,
  primaryAudioStream
}
