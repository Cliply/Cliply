const { EventEmitter } = require("node:events")
const { PassThrough } = require("node:stream")
const {
  HardwareAccelerator,
  selectVideoEncoder,
  softwareFallbackEncoder
} = require("../src/main/services/local-media/hw-accel")

function mockSpawn(handler) {
  return jest.fn((exe, args) => {
    const child = new EventEmitter()
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    child.kill = jest.fn()
    setImmediate(() => handler({ exe, args, child }))
    return child
  })
}

describe("1-frame runtime GPU hardware encoder probing", () => {
  test("requires frame>=1 and progress=end, caches per binary, and selects software fallback when unavailable", async () => {
    const spawnProcess = mockSpawn(({ args, child }) => {
      if (args.includes("h264_videotoolbox")) {
        child.stdout.write("frame=1\nprogress=end\n")
        child.emit("close", 0)
      } else if (args.includes("hevc_videotoolbox")) {
        // Exit 0 without frame>=1 proof is rejected (Frame IncompleteProof rule)
        child.stdout.write("frame=0\nprogress=end\n")
        child.emit("close", 0)
      } else if (args.includes("aac_at")) {
        child.emit("close", 0)
      } else {
        child.emit("close", 187)
      }
    })

    const accel = new HardwareAccelerator({ platform: "darwin", spawnProcess })
    const first = await accel.detect("/synthetic/ffmpeg")
    const second = await accel.detect("/synthetic/ffmpeg")
    expect(first).toBe(second)
    expect(first.videoEncoders).toEqual({ h264: "h264_videotoolbox" })
    expect(first.audioEncoders).toEqual({ aac: "aac_at" })
    // 3 video probes + 1 audio probe on first detect; 0 extra spawns on cached call
    expect(spawnProcess).toHaveBeenCalledTimes(4)

    expect(selectVideoEncoder("h264", first)).toBe("h264_videotoolbox")
    expect(selectVideoEncoder("hevc", first)).toBe("libx265")
    expect(selectVideoEncoder("prores", first)).toBe("prores_ks")
    expect(softwareFallbackEncoder("h264_videotoolbox")).toBe("libx264")
    // Verify prores_videotoolbox uses FFmpeg 8.1 supported p210le pixel format
    const proresCall = spawnProcess.mock.calls.find(([, a]) => a.includes("prores_videotoolbox"))
    expect(proresCall[1]).toEqual(expect.arrayContaining(["-pix_fmt", "p210le"]))
  })

  test("short-circuits missing vendor backends on Windows so failed h264_nvenc skips hevc_nvenc and av1_nvenc", async () => {
    const probed = []
    const spawnProcess = mockSpawn(({ args, child }) => {
      const idx = args.indexOf("-c:v")
      const enc = args[idx + 1]
      probed.push(enc)
      if (enc === "h264_qsv") {
        child.stdout.write("frame=1\nprogress=end\n")
        child.emit("close", 0)
      } else {
        child.emit("close", 1)
      }
    })
    const accel = new HardwareAccelerator({ platform: "win32", spawnProcess })
    const caps = await accel.detect("/synthetic/win-ffmpeg.exe")
    expect(caps.videoEncoders).toEqual({ h264: "h264_qsv" })
    expect(probed).toEqual(["h264_nvenc", "h264_qsv", "hevc_qsv", "hevc_amf"])
    // Verify 256x256 probe size (>= 192x128 NVENC min dimensions) and nv12 on QSV
    const nvencArgs = spawnProcess.mock.calls.find(([, a]) => a.includes("h264_nvenc"))[1]
    expect(nvencArgs).toEqual(expect.arrayContaining(["-video_size", "256x256"]))
    const qsvArgs = spawnProcess.mock.calls.find(([, a]) => a.includes("h264_qsv"))[1]
    expect(qsvArgs).toEqual(expect.arrayContaining(["-pix_fmt", "nv12"]))

    // On Linux, VAAPI probes with -global_quality 25 to match production RC selection
    const linuxCalls = []
    const linuxAccel = new HardwareAccelerator({
      platform: "linux",
      spawnProcess: mockSpawn(({ args, child }) => {
        linuxCalls.push(args)
        if (args.includes("h264_vaapi")) {
          child.stdout.write("frame=1\nprogress=end\n")
          child.emit("close", 0)
        } else {
          child.emit("close", 1)
        }
      })
    })
    const linuxCaps = await linuxAccel.detect("/synthetic/linux-ffmpeg")
    expect(linuxCaps.videoEncoders.h264).toBe("h264_vaapi")
    const vaapiArgs = linuxCalls.find((a) => a.includes("h264_vaapi"))
    expect(vaapiArgs).toEqual(expect.arrayContaining(["-global_quality", "25"]))

    // On a CPU-only Windows VM, only the 3 primary h264 vendor probes run instead of all 7
    const cpuOnlyProbed = []
    const cpuAccel = new HardwareAccelerator({
      platform: "win32",
      spawnProcess: mockSpawn(({ args, child }) => {
        cpuOnlyProbed.push(args[args.indexOf("-c:v") + 1])
        child.emit("close", 1)
      })
    })
    await cpuAccel.detect("/synthetic/cpu-only-ffmpeg.exe")
    expect(cpuOnlyProbed).toEqual(["h264_nvenc", "h264_qsv", "h264_amf"])
  })
})
