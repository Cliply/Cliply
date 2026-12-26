// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest"
import { mediaApi } from "./api"
import { localizeCode, useLocale } from "./i18n"
import {
  computeCompressTargetBounds,
  estimateCompressionPreview,
  formatBytes,
  formatClock,
  isSmartCopyConvert,
  parseClockInput
} from "./local-media-format"
import type { MediaSource } from "./local-media-types"

afterEach(() => {
  delete (window as { electronAPI?: unknown }).electronAPI
  useLocale.setState({ locale: "en" })
})

test("inspection stays on the media bridge and preserves cancelled selection", async () => {
  const media = {
    open: vi.fn(async () => ({ success: true, data: { cancelled: true, source: null } })),
    getState: vi.fn(async () => ({ success: true, data: { source: null, busy: false } })),
    close: vi.fn(async () => ({ success: true, data: { closed: true } }))
  }
  ;(window as unknown as { electronAPI: unknown }).electronAPI = { media }
  expect(await mediaApi.open()).toEqual({ cancelled: true, source: null })
  expect(await mediaApi.getState()).toEqual({ source: null, busy: false })
  expect(await mediaApi.close()).toEqual({ closed: true })
  expect(media.open).toHaveBeenCalledWith()
})

test("preview calls carry opaque IDs and local errors do not replace cookie error translations", async () => {
  const preview = vi.fn(async () => ({
    success: true,
    data: { previewId: "token", url: "cliply-media://source/token" }
  }))
  const releasePreview = vi.fn(async () => ({ success: true, data: { released: true } }))
  ;(window as unknown as { electronAPI: unknown }).electronAPI = {
    media: {
      preview,
      releasePreview,
      open: async () => ({
        success: false,
        error: { code: "PROBE_FAILED", message: "Inspection failed" }
      })
    }
  }
  expect((await mediaApi.preview("source"))!.previewId).toBe("token")
  await mediaApi.releasePreview("token")
  expect(preview).toHaveBeenCalledWith("source")
  expect(releasePreview).toHaveBeenCalledWith("token")
  useLocale.setState({ locale: "ru" })
  await expect(mediaApi.open()).rejects.toThrow("не удалось прочитать файл.")
  expect(localizeCode("PROBE_FAILED", "Cookie check failed")).toBe("тест не удалось завершить.")
})

test("exportNow stays on the narrow export bridge and localizes main refusals", async () => {
  const exportNow = vi.fn(async () => ({
    success: false,
    error: { code: "GIF_TOO_LONG", message: "GIF too long" }
  }))
  ;(window as unknown as { electronAPI: unknown }).electronAPI = { media: { exportNow } }
  useLocale.setState({ locale: "ru" })
  const request = { operation: "gif" as const, sourceId: "opaque", preset: "crisp" as const }
  await expect(mediaApi.exportNow(request)).rejects.toThrow("длина gif ограничена 2 минутами")
  expect(exportNow).toHaveBeenCalledWith(request)
})

test("client-side format helpers compute smart copy, compression budget, bytes, and clock parsing", () => {
  const sample = {
    schemaVersion: 1,
    sourceId: "s1",
    filename: "clip.mp4",
    bytes: 40_000_000,
    duration: 30,
    startTime: 0,
    formatNames: ["mov", "mp4"],
    chapterCount: 0,
    capabilities: {} as MediaSource["capabilities"],
    streams: [
      {
        index: 0,
        type: "video",
        codec: "h264",
        pixelFormat: "yuv420p",
        width: 1920,
        height: 1080,
        averageFrameRate: "60/1",
        duration: 30,
        startTime: 0,
        timeBase: null,
        sampleRate: null,
        channels: null,
        language: null,
        title: null,
        disposition: {},
        rotation: 0
      },
      {
        index: 1,
        type: "audio",
        codec: "aac",
        pixelFormat: null,
        width: null,
        height: null,
        averageFrameRate: null,
        duration: 30,
        startTime: 0,
        timeBase: null,
        sampleRate: 48000,
        channels: 2,
        language: null,
        title: null,
        disposition: {},
        rotation: null
      }
    ]
  } satisfies MediaSource

  expect(isSmartCopyConvert(sample, "mp4", null, null, null)).toBe(true)
  expect(isSmartCopyConvert(sample, "webm", null, null, null)).toBe(false)
  expect(isSmartCopyConvert(sample, "mp4", { start: 2, end: 15 }, null, null)).toBe(false)

  const est = estimateCompressionPreview(sample, 10, null, false)!
  expect(est.height).toBe(720)
  expect(est.estimatedBytes).toBeLessThanOrEqual(10_000_000)

  expect(formatBytes(10_485_760)).toBe("10.0 MB")
  expect(formatClock(65.4)).toBe("1:05.4")
  expect(parseClockInput("1:05.4")).toBeCloseTo(65.4, 2)

  // Smart target bounds: 18 MB 30s video allows <= 17 MB (disabling 25 & 50 MB)
  const small18Mb = { ...sample, bytes: 18 * 1024 * 1024, duration: 30 }
  expect(computeCompressTargetBounds(small18Mb, null, false)).toMatchObject({
    minMb: 1,
    maxMb: 17,
    canTargetSize: true
  })

  // 20-minute 600 MB video requires >= 26 MB (disabling 10 & 25 MB)
  const long20Min = { ...sample, bytes: 600 * 1024 * 1024, duration: 1200 }
  expect(computeCompressTargetBounds(long20Min, null, false)).toMatchObject({
    minMb: 26,
    maxMb: 599,
    canTargetSize: true
  })
})
