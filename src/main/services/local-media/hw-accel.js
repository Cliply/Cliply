// Bounded 1-frame runtime GPU encoder prober adapted from Frame
// (capabilities/hardware.rs, GPL-3.0-or-later) and Shutter Encoder (GPL-3.0).
// Never trusts `ffmpeg -encoders` alone: feeds one 256x256 yuv420p frame via
// stdin (no lavfi dependency; >= 192x128 so NVENC H.264/HEVC/AV1 min-dimension
// caps pass on Turing through Blackwell) and requires frame>=1 + progress=end + exit 0.

const fs = require("node:fs/promises")
const path = require("node:path")
const { spawn } = require("node:child_process")

const PROBE_DIM = 256
const RAW_VIDEO_FRAME = Buffer.concat([
  Buffer.alloc(PROBE_DIM * PROBE_DIM, 16),
  Buffer.alloc((PROBE_DIM * PROBE_DIM) / 2, 128)
])
const RAW_AUDIO_CHUNK = Buffer.alloc(4800 * 2 * 2, 0) // 0.1s 48kHz stereo s16le

const PLATFORM_VIDEO_PROBES = {
  darwin: [
    { name: "h264_videotoolbox", family: "h264", extraArgs: ["-allow_sw", "0", "-require_sw", "0"] },
    { name: "hevc_videotoolbox", family: "hevc", extraArgs: ["-allow_sw", "0", "-require_sw", "0"] },
    { name: "prores_videotoolbox", family: "prores", pixFmt: "p210le", extraArgs: ["-profile:v", "2", "-allow_sw", "0"] }
  ],
  win32: [
    { name: "h264_nvenc", family: "h264", extraArgs: [] },
    { name: "hevc_nvenc", family: "hevc", extraArgs: [] },
    { name: "av1_nvenc", family: "av1", extraArgs: [] },
    { name: "h264_qsv", family: "h264", pixFmt: "nv12", extraArgs: [] },
    { name: "hevc_qsv", family: "hevc", pixFmt: "nv12", extraArgs: [] },
    { name: "h264_amf", family: "h264", extraArgs: [] },
    { name: "hevc_amf", family: "hevc", extraArgs: [] }
  ],
  linux: [
    { name: "h264_nvenc", family: "h264", extraArgs: [] },
    { name: "hevc_nvenc", family: "hevc", extraArgs: [] },
    { name: "av1_nvenc", family: "av1", extraArgs: [] },
    { name: "h264_vaapi", family: "h264", vaapi: true, extraArgs: [] },
    { name: "hevc_vaapi", family: "hevc", vaapi: true, extraArgs: [] },
    { name: "h264_qsv", family: "h264", pixFmt: "nv12", extraArgs: [] },
    { name: "hevc_qsv", family: "hevc", pixFmt: "nv12", extraArgs: [] }
  ]
}

const SOFTWARE_ENCODERS = {
  h264: "libx264",
  hevc: "libx265",
  av1: "libsvtav1",
  vp9: "libvpx-vp9",
  prores: "prores_ks"
}

const HARDWARE_TO_SOFTWARE = {
  h264_videotoolbox: "libx264",
  h264_nvenc: "libx264",
  h264_qsv: "libx264",
  h264_amf: "libx264",
  h264_vaapi: "libx264",
  hevc_videotoolbox: "libx265",
  hevc_nvenc: "libx265",
  hevc_qsv: "libx265",
  hevc_amf: "libx265",
  hevc_vaapi: "libx265",
  av1_nvenc: "libsvtav1",
  prores_videotoolbox: "prores_ks"
}

const EMPTY_CAPABILITIES = Object.freeze({
  videoEncoders: Object.freeze({}),
  audioEncoders: Object.freeze({}),
  vaapiDevice: null
})

function cleanHelperEnv(env = process.env) {
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([key]) => key.toUpperCase() !== "FFREPORT")
  )
  // Prevent AppImage's bundled ${APPDIR}/usr/lib from shadowing host GPU
  // driver libraries (libva, *_drv_video.so, libcuda) inside ffmpeg/ffprobe.
  if (process.platform === "linux" && cleaned.APPIMAGE && cleaned.APPDIR && cleaned.LD_LIBRARY_PATH) {
    const appDirPrefix = `${path.resolve(cleaned.APPDIR)}${path.sep}`
    const kept = cleaned.LD_LIBRARY_PATH
      .split(":")
      .filter((entry) => entry && !path.resolve(entry).startsWith(appDirPrefix))
    if (kept.length > 0) cleaned.LD_LIBRARY_PATH = kept.join(":")
    else delete cleaned.LD_LIBRARY_PATH
  }
  return cleaned
}

function cleanEnv(env = process.env) {
  return cleanHelperEnv(env)
}

async function discoverVaapiDevices() {
  try {
    const entries = await fs.readdir("/dev/dri")
    const nodes = entries
      .filter((name) => /^renderD\d+$/.test(name))
      .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)))
      .slice(0, 4)
      .map((name) => `/dev/dri/${name}`)
    return nodes.length > 0 ? nodes : ["/dev/dri/renderD128"]
  } catch {
    return ["/dev/dri/renderD128"]
  }
}

function runBoundedProbe(executable, args, inputBuffer, { spawnProcess = spawn, timeoutMs = 4000 } = {}) {
  return new Promise((resolve) => {
    let child
    let settled = false
    let stdout = ""
    let timer
    let killTimer
    const finish = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      clearTimeout(killTimer)
      resolve(ok)
    }
    try {
      child = spawnProcess(executable, args, {
        shell: false,
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
        env: cleanEnv()
      })
      child.stdout.on("data", (chunk) => {
        if (stdout.length < 16384) stdout += chunk.toString("utf8")
      })
      child.stdin.on("error", () => {})
      child.on("error", () => finish(false))
      child.once("close", (code) => {
        if (code !== 0) return finish(false)
        const frames = Number(/frame=\s*(\d+)/.exec(stdout)?.[1] || 0)
        const ended = /progress=end/.test(stdout)
        finish(frames >= 1 && ended)
      })
      timer = setTimeout(() => {
        try { child.kill("SIGTERM") } catch { /* ignore */ }
        killTimer = setTimeout(() => {
          try { child.kill("SIGKILL") } catch { /* ignore */ }
          finish(false)
        }, 300)
        killTimer.unref?.()
      }, timeoutMs)
      timer.unref?.()
      child.stdin.end(inputBuffer)
    } catch {
      finish(false)
    }
  })
}

function runAudioProbe(executable, encoder, { spawnProcess = spawn, timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    let child
    let settled = false
    let timer
    let killTimer
    const finish = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      clearTimeout(killTimer)
      resolve(ok)
    }
    try {
      child = spawnProcess(
        executable,
        [
          "-hide_banner", "-loglevel", "error", "-nostdin",
          "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0",
          "-c:a", encoder, "-b:a", "160k", "-f", "null", "-"
        ],
        {
          shell: false,
          windowsHide: true,
          stdio: ["pipe", "ignore", "ignore"],
          env: cleanEnv()
        }
      )
      child.stdin.on("error", () => {})
      child.on("error", () => finish(false))
      child.once("close", (code) => finish(code === 0))
      timer = setTimeout(() => {
        try { child.kill("SIGTERM") } catch { /* ignore */ }
        killTimer = setTimeout(() => {
          try { child.kill("SIGKILL") } catch { /* ignore */ }
          finish(false)
        }, 300)
        killTimer.unref?.()
      }, timeoutMs)
      timer.unref?.()
      child.stdin.end(RAW_AUDIO_CHUNK)
    } catch {
      finish(false)
    }
  })
}

function buildVideoProbeArgs(spec, vaapiDevice = "/dev/dri/renderD128") {
  const base = [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-nostats",
    "-progress", "pipe:1",
    "-f", "rawvideo", "-pixel_format", "yuv420p", "-video_size", `${PROBE_DIM}x${PROBE_DIM}`, "-framerate", "1",
    "-i", "pipe:0",
    "-frames:v", "1", "-an"
  ]
  if (spec.vaapi) {
    return [
      ...base,
      "-vaapi_device", vaapiDevice,
      "-vf", "format=nv12,hwupload",
      ...spec.extraArgs,
      "-c:v", spec.name,
      "-global_quality", "25",
      "-f", "null", "-"
    ]
  }
  return [
    ...base,
    "-c:v", spec.name,
    "-pix_fmt", spec.pixFmt || "yuv420p",
    ...spec.extraArgs,
    "-f", "null", "-"
  ]
}

async function binaryStamp(executable) {
  try {
    const real = await fs.realpath(executable)
    const stat = await fs.stat(real)
    return `${real}:${stat.size}:${Math.trunc(stat.mtimeMs)}`
  } catch {
    return null
  }
}

class HardwareAccelerator {
  constructor({ platform = process.platform, spawnProcess = spawn, timeoutMs = 4000 } = {}) {
    this.platform = platform
    this.spawnProcess = spawnProcess
    this.timeoutMs = timeoutMs
    this.cache = new Map()
    this.inflight = new Map()
  }

  invalidate() {
    this.cache.clear()
    this.inflight.clear()
  }

  async detect(executable) {
    if (!executable || typeof executable !== "string") return EMPTY_CAPABILITIES
    const stamp = (await binaryStamp(executable)) || executable
    if (this.cache.has(stamp)) return this.cache.get(stamp)
    if (this.inflight.has(stamp)) return this.inflight.get(stamp)

    const work = this._probeAll(executable).then((result) => {
      this.inflight.delete(stamp)
      // Confirm the FFmpeg binary did not change while probing (Frame RuntimeChanged guard).
      return binaryStamp(executable).then((after) => {
        if (!after || after === stamp || stamp === executable) {
          this.cache.set(stamp, result)
        }
        return result
      })
    }).catch(() => {
      this.inflight.delete(stamp)
      return EMPTY_CAPABILITIES
    })

    this.inflight.set(stamp, work)
    return work
  }

  async _probeAll(executable) {
    const specs = PLATFORM_VIDEO_PROBES[this.platform] || []
    const videoEncoders = {}
    const failedVendors = new Set()
    let vaapiDevice = null
    const vaapiCandidates = this.platform === "linux" ? await discoverVaapiDevices() : []

    for (const spec of specs) {
      // Stop probing lower-priority hardware backends once a family succeeds.
      if (videoEncoders[spec.family]) continue
      const vendor = /_(nvenc|qsv|amf|vaapi)$/.exec(spec.name)?.[1] || null
      if (vendor && failedVendors.has(vendor)) continue

      if (spec.vaapi) {
        const devices = vaapiDevice ? [vaapiDevice] : vaapiCandidates
        let matched = false
        for (const candidate of devices) {
          const ok = await runBoundedProbe(
            executable,
            buildVideoProbeArgs(spec, candidate),
            RAW_VIDEO_FRAME,
            { spawnProcess: this.spawnProcess, timeoutMs: this.timeoutMs }
          )
          if (ok) {
            vaapiDevice = candidate
            videoEncoders[spec.family] = spec.name
            matched = true
            break
          }
        }
        if (!matched && spec.family === "h264") failedVendors.add("vaapi")
        continue
      }

      const ok = await runBoundedProbe(
        executable,
        buildVideoProbeArgs(spec),
        RAW_VIDEO_FRAME,
        { spawnProcess: this.spawnProcess, timeoutMs: this.timeoutMs }
      )
      if (ok) videoEncoders[spec.family] = spec.name
      else if (vendor && spec.family === "h264") failedVendors.add(vendor)
    }

    const audioEncoders = {}
    if (this.platform === "darwin") {
      const aacAt = await runAudioProbe(executable, "aac_at", {
        spawnProcess: this.spawnProcess,
        timeoutMs: Math.min(3000, this.timeoutMs)
      })
      if (aacAt) audioEncoders.aac = "aac_at"
    }

    return Object.freeze({
      videoEncoders: Object.freeze(videoEncoders),
      audioEncoders: Object.freeze(audioEncoders),
      vaapiDevice
    })
  }
}

function selectVideoEncoder(family, capabilities, { preferHardware = true } = {}) {
  if (preferHardware && capabilities?.videoEncoders?.[family]) {
    return capabilities.videoEncoders[family]
  }
  return SOFTWARE_ENCODERS[family] || "libx264"
}

function selectAudioEncoder(family, capabilities) {
  if (family === "aac" && capabilities?.audioEncoders?.aac) {
    return capabilities.audioEncoders.aac
  }
  const map = {
    aac: "aac",
    mp3: "libmp3lame",
    opus: "libopus",
    wav: "pcm_s16le",
    pcm_s16le: "pcm_s16le",
    flac: "flac",
    alac: "alac"
  }
  return map[family] || "aac"
}

function softwareFallbackEncoder(encoder) {
  return HARDWARE_TO_SOFTWARE[encoder] || null
}

function isHardwareEncoder(encoder) {
  return Boolean(encoder && Object.hasOwn(HARDWARE_TO_SOFTWARE, encoder))
}

module.exports = {
  HardwareAccelerator,
  EMPTY_CAPABILITIES,
  RAW_VIDEO_FRAME,
  buildVideoProbeArgs,
  selectVideoEncoder,
  selectAudioEncoder,
  softwareFallbackEncoder,
  isHardwareEncoder
}
