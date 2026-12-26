const {
  planExport,
  estimateCompression,
  validateOutput
} = require("../src/main/services/local-media/format-plan")

const baseSource = (overrides = {}) => ({
  sourceId: "src-1",
  filename: "clip.webm",
  duration: 30,
  formatNames: ["matroska", "webm"],
  streams: [
    {
      index: 0,
      type: "video",
      codec: "vp9",
      pixelFormat: "yuv420p",
      width: 1920,
      height: 1080,
      averageFrameRate: "60/1",
      disposition: {},
      rotation: 0
    },
    {
      index: 1,
      type: "audio",
      codec: "opus",
      sampleRate: 48000,
      channels: 2,
      disposition: { default: 1 }
    }
  ],
  ...overrides
})

describe("declarative local media format planner", () => {
  test("transcodes VP9+Opus WebM into Universal H.264+AAC MP4 using hardware when available", () => {
    const hw = {
      videoEncoders: { h264: "h264_videotoolbox" },
      audioEncoders: { aac: "aac_at" }
    }
    const plan = planExport(
      baseSource(),
      { operation: "convert", sourceId: "src-1", preset: "mp4" },
      hw
    )
    expect(plan.mode).toBe("hardware")
    expect(plan.videoEncoder).toBe("h264_videotoolbox")
    const [pass] = plan.buildPasses()
    expect(pass.args).toEqual(expect.arrayContaining(["-c:v", "h264_videotoolbox", "-q:v", "65", "-c:a", "aac_at", "-movflags", "+faststart"]))
    const [fallback] = plan.buildFallbackPasses()
    expect(fallback.args).toEqual(expect.arrayContaining(["-c:v", "libx264", "-c:a", "aac"]))
  })

  test("smart-copies H.264 video while auto-transcoding silent Opus audio into AAC for MP4", () => {
    const source = baseSource({
      streams: [
        { index: 0, type: "video", codec: "h264", pixelFormat: "yuv420p", width: 1280, height: 720, disposition: {} },
        { index: 1, type: "audio", codec: "opus", sampleRate: 48000, channels: 2, disposition: { default: 1 } }
      ]
    })
    const plan = planExport(source, { operation: "convert", sourceId: "src-1", preset: "mp4" })
    expect(plan.mode).toBe("smart-audio")
    const [pass] = plan.buildPasses()
    expect(pass.args).toEqual(expect.arrayContaining(["-c:v", "copy", "-c:a", "aac"]))
  })

  test("full stream-copy fast-path triggers when H.264 + AAC already fit MP4", () => {
    const source = baseSource({
      formatNames: ["mov", "mp4"],
      streams: [
        { index: 0, type: "video", codec: "h264", pixelFormat: "yuv420p", width: 1280, height: 720, disposition: {} },
        { index: 1, type: "audio", codec: "aac", sampleRate: 48000, channels: 2, disposition: { default: 1 } }
      ]
    })
    const plan = planExport(source, { operation: "convert", sourceId: "src-1", preset: "mp4" })
    expect(plan.mode).toBe("copy")
    const [pass] = plan.buildPasses()
    expect(pass.args).toEqual(expect.arrayContaining(["-c:v", "copy", "-c:a", "copy"]))
  })

  test("HEVC tags output with hvc1, WebM VP9 includes -b:v 0, and ProRes enforces CFR + apl0", () => {
    const hevc = planExport(baseSource(), { operation: "convert", sourceId: "src-1", preset: "hevc" })
    expect(hevc.buildPasses()[0].args).toEqual(expect.arrayContaining(["-c:v", "libx265", "-tag:v", "hvc1"]))

    const webm = planExport(
      baseSource({
        streams: [
          { index: 0, type: "video", codec: "h264", pixelFormat: "yuv420p", width: 1280, height: 720, disposition: {} },
          { index: 1, type: "audio", codec: "aac", sampleRate: 48000, channels: 6, disposition: {} }
        ]
      }),
      { operation: "convert", sourceId: "src-1", preset: "webm" }
    )
    // 5.1ch downmixed to safe 2ch for libopus
    expect(webm.buildPasses()[0].args).toEqual(expect.arrayContaining(["-c:v", "libvpx-vp9", "-b:v", "0", "-row-mt", "1", "-c:a", "libopus", "-ac", "2"]))

    const prores = planExport(baseSource(), { operation: "convert", sourceId: "src-1", preset: "prores" })
    expect(prores.extension).toBe("mov")
    expect(prores.buildPasses()[0].args).toEqual(expect.arrayContaining(["-fps_mode", "cfr", "-c:v", "prores_ks", "-vendor", "apl0", "-c:a", "pcm_s16le"]))
  })

  test("duration-aware 10 MB Discord compression steps down resolution/audio and builds 2-pass libx264", () => {
    const est = estimateCompression(baseSource({ duration: 60 }), { targetMb: 10 })
    expect(est.videoKbps).toBeGreaterThan(1000)
    expect(est.maxHeight).toBe(540)
    expect(est.estimatedBytes).toBeLessThanOrEqual(10_000_000)

    const plan = planExport(baseSource({ duration: 60 }), {
      operation: "compress",
      sourceId: "src-1",
      targetMb: 10,
      trim: { start: 5, end: 25 }
    })
    expect(plan.mode).toBe("two-pass")
    expect(plan.duration).toBe(20)
    const passes = plan.buildPasses({ passLogPrefix: "/tmp/owned/pass" })
    expect(passes).toHaveLength(2)
    expect(passes[0].writesOutput).toBe(false)
    expect(passes[1].writesOutput).toBe(true)
    expect(passes[0].args.indexOf("-ss")).toBeLessThan(passes[0].args.indexOf("-i"))
  })

  test("GIF places -ss before -i for trimmed palette sampling and rejects clips > 2 minutes", () => {
    const gif = planExport(baseSource({ duration: 40 }), {
      operation: "gif",
      sourceId: "src-1",
      preset: "crisp",
      trim: { start: 10, end: 15 }
    })
    const [pass] = gif.buildPasses()
    expect(pass.args.indexOf("-ss")).toBeLessThan(pass.args.indexOf("-i"))
    expect(pass.args.join(" ")).toContain("palettegen=stats_mode=diff")
    expect(pass.args.join(" ")).toContain("paletteuse=dither=sierra2_4a")

    expect(() =>
      planExport(baseSource({ duration: 180 }), { operation: "gif", sourceId: "src-1", preset: "crisp" })
    ).toThrow(expect.objectContaining({ code: "GIF_TOO_LONG" }))
  })

  test("audio extraction transcodes to MP3/FLAC/WAV/M4A and copies when codec matches untrimmed", () => {
    const mp3 = planExport(baseSource(), { operation: "audio", sourceId: "src-1", format: "mp3" })
    expect(mp3.mode).toBe("software")
    expect(mp3.buildPasses()[0].args).toEqual(expect.arrayContaining(["-vn", "-c:a", "libmp3lame", "-b:a", "320k"]))

    const opusCopy = planExport(baseSource(), { operation: "audio", sourceId: "src-1", format: "opus" })
    expect(opusCopy.mode).toBe("copy")
    expect(opusCopy.buildPasses()[0].args).toEqual(expect.arrayContaining(["-vn", "-c:a", "copy"]))

    validateOutput(mp3, { formatNames: ["mp3"], duration: 30, streams: [{ type: "audio", codec: "mp3", duration: 30 }] }, 5000)
  })

  test("odd-height video < maxHeight enforces even output height, and GIF uses stream index + maxHeight", () => {
    const oddSource = baseSource({
      streams: [
        { index: 0, type: "video", codec: "mjpeg", disposition: { attached_pic: 1 }, width: 600, height: 600 },
        { index: 4, type: "video", codec: "vp9", pixelFormat: "yuv420p", width: 1280, height: 721, averageFrameRate: "30/1", realFrameRate: "1000/1", disposition: {} }
      ]
    })
    const converted = planExport(oddSource, {
      operation: "convert",
      sourceId: "src-1",
      preset: "mp4",
      maxHeight: 1080
    })
    expect(converted.buildPasses()[0].args.join(" ")).toContain("max(2,trunc(min(ih,1080)/2)*2)")

    // ProRes caps VFR 1000/1 nominal frame rate
    const prores = planExport(oddSource, { operation: "convert", sourceId: "src-1", preset: "prores" })
    expect(prores.buildPasses()[0].args.join(" ")).toContain("fps=30")

    // GIF maps [0:4] (skipping attached_pic at 0:0) and bounds height to 720p
    const gif = planExport(oddSource, { operation: "gif", sourceId: "src-1", preset: "hd" })
    const gifArgs = gif.buildPasses()[0].args.join(" ")
    expect(gifArgs).toContain("[0:4]fps=")
    expect(gifArgs).toContain("scale=-1:'min(ih,720)':flags=lanczos")
  })

  test("overflowing 100 kbps floor on very long clips reports true estimatedBytes; balanced QSV/VAAPI & ADTS AAC validate cleanly", () => {
    const longEst = estimateCompression(baseSource({ duration: 1800 }), { targetMb: 10 })
    expect(longEst.videoKbps).toBe(100)
    expect(longEst.lowBitrateWarning).toBe(true)
    expect(longEst.estimatedBytes).toBeGreaterThan(30_000_000)

    const balancedVaapi = planExport(
      baseSource(),
      { operation: "compress", sourceId: "src-1", targetMb: null },
      { videoEncoders: { h264: "h264_vaapi" }, audioEncoders: { aac: "aac_at" } }
    )
    expect(balancedVaapi.mode).toBe("hardware")
    expect(balancedVaapi.buildPasses()[0].args).toEqual(expect.arrayContaining(["-c:v", "h264_vaapi", "-c:a", "aac_at"]))
    expect(balancedVaapi.buildPasses()[0].args.join(" ")).toContain("format=nv12,hwupload")
    expect(balancedVaapi.buildFallbackPasses()[0].args).toEqual(expect.arrayContaining(["-c:v", "libx264", "-c:a", "aac"]))

    // Shorter audio stream inside longer container + VBR ADTS .aac validation
    const shortAudioSource = baseSource({
      duration: 120,
      streams: [{ index: 2, type: "audio", codec: "aac", duration: 45, sampleRate: 48000, channels: 2, disposition: { default: 1 } }]
    })
    const m4a = planExport(shortAudioSource, { operation: "audio", sourceId: "src-1", format: "m4a" })
    expect(m4a.duration).toBe(45)
    validateOutput(m4a, { formatNames: ["mov", "mp4"], duration: 45, streams: [{ type: "audio", codec: "aac", duration: 45 }] }, 4096)

    const adts = planExport(shortAudioSource, { operation: "extractAudio", sourceId: "src-1", format: "aac" })
    validateOutput(adts, { formatNames: ["aac"], duration: 62, streams: [{ type: "audio", codec: "aac", duration: 62 }] }, 4096)

    // Custom integer targetMb (e.g. 16 MB or 200 MB) builds 2-pass libx264; fractional or out-of-range rejects
    const custom16 = planExport(baseSource({ duration: 45 }), {
      operation: "compress",
      sourceId: "src-1",
      targetMb: 16
    })
    expect(custom16.mode).toBe("two-pass")
    expect(custom16.targetMb).toBe(16)
    expect(custom16.suffix).toBe("16mb")
    expect(() =>
      planExport(baseSource({ duration: 45 }), {
        operation: "compress",
        sourceId: "src-1",
        targetMb: 12.5
      })
    ).toThrow(expect.objectContaining({ code: "REQUEST_INVALID" }))

    // Light (1080p CRF 23) and Max (720p 30fps CRF 30 + anti-inflation VBV cap) single-pass tiers
    const lightPlan = planExport(baseSource({ bytes: 50_000_000, duration: 100 }), {
      operation: "compress",
      sourceId: "src-1",
      targetMb: null,
      quality: "light"
    })
    expect(lightPlan.quality).toBe("light")
    expect(lightPlan.suffix).toBe("light")
    expect(lightPlan.buildPasses()[0].args).toEqual(
      expect.arrayContaining(["-crf", "23", "-b:a", "160k", "-maxrate"])
    )

    const maxPlan = planExport(
      baseSource({ bytes: 15_000_000, duration: 60 }),
      { operation: "compress", sourceId: "src-1", targetMb: null, quality: "max" },
      { videoEncoders: { h264: "h264_videotoolbox" }, audioEncoders: { aac: "aac_at" } }
    )
    expect(maxPlan.quality).toBe("max")
    expect(maxPlan.outputHeight).toBe(720)
    expect(maxPlan.suffix).toBe("compact")
    expect(maxPlan.buildPasses()[0].args).toEqual(
      expect.arrayContaining(["-c:v", "h264_videotoolbox", "-q:v", "42", "-b:a", "96k", "-maxrate"])
    )
  })
})
