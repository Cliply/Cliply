// @vitest-environment jsdom
import { StrictMode } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { mediaApi } from "@/lib/api"
import { useLocale } from "@/lib/i18n"
import { en } from "@/lib/i18n/en"
import { ru } from "@/lib/i18n/ru"
import { useLocalExport } from "@/lib/stores/localExportStore"
import { localMediaActions, useLocalMedia } from "@/lib/stores/localMediaStore"
import type { MediaSource } from "@/lib/local-media-types"
import { WorkspaceDock } from "@/components/layout/WorkspaceDock"
import { LocalExportEvents } from "./LocalExportStatus"
import { NativeMediaPlayer } from "./NativeMediaPlayer"
import MediaPage from "@/pages/MediaPage"

vi.mock("@/lib/api", () => ({
  mediaApi: {
    open: vi.fn(),
    openDroppedFile: vi.fn(),
    openDownload: vi.fn(),
    close: vi.fn(),
    getState: vi.fn(),
    preview: vi.fn(),
    releasePreview: vi.fn(),
    prepareExport: vi.fn(),
    startExport: vi.fn(),
    exportNow: vi.fn(),
    cancelExport: vi.fn(),
    exportState: vi.fn(),
    revealOutput: vi.fn(),
    dragOutput: vi.fn(),
    onExportUpdated: vi.fn(() => () => {})
  }
}))

const source = {
  schemaVersion: 1,
  sourceId: "11111111-1111-4111-8111-111111111111",
  filename: "synthetic.mp4",
  bytes: 52_428_800,
  duration: 20,
  startTime: 0,
  formatNames: ["mov", "mp4"],
  streams: [
    {
      index: 3,
      type: "video",
      codec: "h264",
      pixelFormat: "yuv420p",
      width: 1920,
      height: 1080,
      averageFrameRate: "30/1",
      duration: 20,
      startTime: 0,
      timeBase: "1/30000",
      sampleRate: null,
      channels: null,
      language: "und",
      title: "Picture",
      disposition: {},
      rotation: 0
    },
    {
      index: 7,
      type: "audio",
      codec: "aac",
      pixelFormat: null,
      width: null,
      height: null,
      averageFrameRate: null,
      duration: 20,
      startTime: 0,
      timeBase: "1/48000",
      sampleRate: 48000,
      channels: 2,
      language: "eng",
      title: "Voice",
      disposition: { default: 1 },
      rotation: null
    }
  ],
  chapterCount: 0,
  capabilities: {
    probe: { status: "available", reason: null, message: null },
    nativePreview: { status: "unchecked", reason: "PREVIEW_NOT_TESTED", message: null },
    convert: { status: "available", reason: null, message: null },
    compress: { status: "available", reason: null, message: null },
    audio: { status: "available", reason: null, message: null },
    extractAudio: { status: "available", reason: null, message: null },
    gif: { status: "available", reason: null, message: null }
  }
} as MediaSource

const grant = {
  sourceId: source.sourceId,
  previewId: "a".repeat(64),
  url: `cliply-media://source/${"a".repeat(64)}`,
  mime: "video/mp4",
  expiresAt: Date.now() + 100000
}

beforeEach(() => {
  vi.clearAllMocks()
  useLocale.setState({ locale: "en" })
  useLocalMedia.setState({
    source: null,
    busy: false,
    error: null,
    errorCode: null,
    errorFallback: null,
    position: 0
  })
  useLocalExport.setState({
    snapshot: { revision: -1, preparing: false, plan: null, job: null, recoveryError: null },
    pending: false,
    error: null,
    errorCode: null,
    errorFallback: null,
    dismissedJobId: null,
    dismissRecovery: false,
    outboundDragUntil: 0,
    loopPlayback: false,
    tab: "convert",
    trim: null,
    convertPreset: "mp4",
    maxHeight: null,
    maxFps: null,
    mute: false,
    compressTargetMb: null,
    compressQuality: "balanced",
    audioFormat: "mp3",
    audioStreamIndex: null,
    gifPreset: "crisp"
  })
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(1920)
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {})
  vi.mocked(mediaApi.preview).mockResolvedValue(grant)
  vi.mocked(mediaApi.releasePreview).mockResolvedValue({ released: true })
  vi.mocked(mediaApi.close).mockResolvedValue({ closed: true })
  vi.mocked(mediaApi.getState).mockImplementation(async () => ({
    source: useLocalMedia.getState().source,
    busy: false
  }))
  vi.mocked(mediaApi.exportNow).mockResolvedValue({
    cancelled: false,
    snapshot: {
      revision: 1,
      preparing: false,
      plan: null,
      recoveryError: null,
      job: {
        jobId: "22222222-2222-4222-8222-222222222222",
        outputName: "synthetic-10mb.mp4",
        sourceBytes: 52_428_800,
        outputBytes: 9_437_184,
        state: "completed",
        progress: 100,
        error: null
      }
    }
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test("dock switches to formatter, opens source after selection, exposes all 4 modes, trims, exports, and supports drag-out", { timeout: 15000 }, async () => {
  vi.mocked(mediaApi.open)
    .mockResolvedValueOnce({ cancelled: true, source: null })
    .mockResolvedValueOnce({ cancelled: false, source })

  render(
    <MemoryRouter initialEntries={["/"]}>
      <WorkspaceDock />
      <Routes>
        <Route path="/" element={<div data-testid="home-stub" />} />
        <Route path="/media" element={<MediaPage />} />
      </Routes>
    </MemoryRouter>
  )

  fireEvent.click(screen.getByRole("tab", { name: en["dock.formatter"] }))
  await screen.findByRole("heading", { name: en["media.title"] })

  fireEvent.click(screen.getByRole("button", { name: en["media.open"] }))
  await waitFor(() => expect(useLocalMedia.getState().busy).toBe(false))
  expect(useLocalMedia.getState().source).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: en["media.open"] }))
  await waitFor(() => expect(useLocalMedia.getState().source?.sourceId).toBe(source.sourceId))
  expect(screen.getAllByText("synthetic.mp4").length).toBeGreaterThan(0)
  expect(screen.getByText(en["media.instantCopyBadge"])).toBeTruthy()
  expect(screen.getByRole("link", { name: en["feedback.cta"] })).toBeTruthy()
  expect(screen.getByRole("link", { name: en["feedback.donate"] })).toBeTruthy()

  // Update trim start & end and switch to Compress -> 10 MB
  const startInput = screen.getByLabelText(en["media.trimStart"]) as HTMLInputElement
  fireEvent.change(startInput, { target: { value: "2.0" } })
  fireEvent.blur(startInput)
  expect(useLocalExport.getState().trim?.start).toBeCloseTo(2.0, 2)

  // Default compress target is Balanced (null) before switching to 10 MB
  expect(useLocalExport.getState().compressTargetMb).toBeNull()
  act(() => {
    useLocalExport.setState({ tab: "compress" })
  })
  expect(
    screen
      .getByRole("radio", { name: new RegExp(en["media.sizeBalanced"]) })
      .getAttribute("aria-checked")
  ).toBe("true")
  // 50.0 MB source auto-disables 50 mb target while keeping 10 mb & 25 mb enabled
  expect(
    (screen.getByRole("radio", { name: en["media.size50"] }) as HTMLButtonElement).disabled
  ).toBe(true)
  expect(
    (screen.getByRole("radio", { name: en["media.size10"] }) as HTMLButtonElement).disabled
  ).toBe(false)

  // Auto quality tiers (light / balanced / max) switch cleanly and update live cap badge
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(en["media.qualityMax"]) }))
  expect(useLocalExport.getState().compressQuality).toBe("max")
  expect(useLocalExport.getState().compressTargetMb).toBeNull()
  expect(screen.getByText(/auto 720p/)).toBeTruthy()

  // Custom MB input supports arbitrary integer targets (e.g. 16 MB) and overrides auto quality tier
  const customInput = screen.getByLabelText(en["media.customSizeLabel"]) as HTMLInputElement
  fireEvent.change(customInput, { target: { value: "16" } })
  fireEvent.blur(customInput)
  expect(useLocalExport.getState().compressTargetMb).toBe(16)

  fireEvent.click(screen.getByRole("radio", { name: en["media.size10"] }))
  expect(useLocalExport.getState().compressTargetMb).toBe(10)
  fireEvent.click(screen.getByRole("button", { name: en["media.exportCtaCompress"] }))
  await waitFor(() => expect(mediaApi.exportNow).toHaveBeenCalledTimes(1))
  expect(mediaApi.exportNow).toHaveBeenCalledWith(
    expect.objectContaining({
      operation: "compress",
      sourceId: source.sourceId,
      targetMb: 10,
      trim: { start: 2, end: 20 }
    })
  )

  // Completed job shows savings badge and draggable output chip
  await screen.findByText(/50\.0 MB → 9\.0 MB \(-82%\)/)
  const dragChip = screen.getByTitle(en["media.dragToApp"])
  fireEvent.dragStart(dragChip)
  expect(mediaApi.dragOutput).toHaveBeenCalledWith("22222222-2222-4222-8222-222222222222")

  // Locale switches cleanly to Russian and close releases preview
  act(() => useLocale.setState({ locale: "ru" }))
  expect(screen.getByRole("heading", { name: ru["media.title"] })).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: ru["media.close"] }))
  await screen.findByText(ru["media.dropLabel"])
  expect(mediaApi.releasePreview).toHaveBeenCalledWith(grant.previewId)
})

test("missing helper has a readable alert; cancellation discards a late open reply", async () => {
  vi.mocked(mediaApi.open).mockRejectedValueOnce(
    new Error("Local inspection needs FFprobe. Downloads are still available.")
  )
  render(
    <MemoryRouter initialEntries={["/media"]}>
      <MediaPage />
    </MemoryRouter>
  )
  fireEvent.click(screen.getByRole("button", { name: en["media.open"] }))
  expect((await screen.findByRole("alert")).textContent).toContain("FFprobe")

  let resolve!: (result: { source: MediaSource; cancelled: boolean }) => void
  vi.mocked(mediaApi.open).mockImplementationOnce(() => new Promise((r) => { resolve = r }))
  fireEvent.click(screen.getByRole("button", { name: en["media.open"] }))
  fireEvent.click(screen.getByRole("button", { name: en["media.cancel"] }))
  await act(async () => {
    resolve({ source, cancelled: false })
  })
  expect(useLocalMedia.getState().source).toBeNull()
  expect(useLocalMedia.getState().busy).toBe(false)
})

test("native events report seek/end/error without losing source; retry reloads preview", async () => {
  useLocalMedia.setState({ source })
  render(<NativeMediaPlayer source={source} busy={false} />)
  const player = screen.getByLabelText(en["media.player"]) as HTMLVideoElement
  await waitFor(() => expect(player.getAttribute("src")).toBe(grant.url))
  fireEvent.seeking(player)
  expect(screen.getByRole("status").textContent).toBe(en["media.seeking"])
  fireEvent.ended(player)
  expect(screen.getByRole("status").textContent).toBe(en["media.ended"])
  fireEvent.error(player)
  await screen.findByRole("alert")
  expect(screen.getByRole("alert").textContent).toBe(en["media.previewUnavailable"])
  expect(useLocalMedia.getState().source).toBe(source)
  fireEvent.click(screen.getByRole("button", { name: en["media.retryPreview"] }))
  await waitFor(() => expect(mediaApi.preview).toHaveBeenCalledTimes(2))
  expect(mediaApi.releasePreview).toHaveBeenCalledWith(grant.previewId)
})

test("returning restores position, strict effects discard stale access, and cleanup stops media", async () => {
  useLocalMedia.setState({ source, position: 2 })
  const view = render(
    <StrictMode>
      <NativeMediaPlayer source={source} busy={false} />
    </StrictMode>
  )
  const player = screen.getByLabelText(en["media.player"]) as HTMLVideoElement
  await waitFor(() => expect(player.getAttribute("src")).toBe(grant.url))
  Object.defineProperty(player, "duration", { value: 20 })
  Object.defineProperty(player, "readyState", { value: 4 })
  fireEvent.loadedMetadata(player)
  expect(player.currentTime).toBe(2)
  player.currentTime = 3
  fireEvent.timeUpdate(player)
  view.unmount()
  expect(useLocalMedia.getState().position).toBe(3)
  expect(player.getAttribute("src")).toBeNull()
  expect(player.pause).toHaveBeenCalled()
  expect(mediaApi.releasePreview).toHaveBeenCalled()
})

test("expiry removes the resource and explains how to restore preview", async () => {
  vi.useFakeTimers()
  vi.mocked(mediaApi.preview).mockResolvedValue({ ...grant, expiresAt: Date.now() + 1000 })
  await act(async () => {
    render(<NativeMediaPlayer source={source} busy={false} />)
  })
  await act(async () => {
    vi.advanceTimersByTime(1001)
  })
  expect(screen.getByRole("alert").textContent).toBe(en["media.expired"])
  expect(screen.getByLabelText(en["media.player"]).getAttribute("src")).toBeNull()
  expect(mediaApi.releasePreview).toHaveBeenCalledWith(grant.previewId)
})

test("cover artwork does not turn an audio file into video and defaults formatter tab to Audio", async () => {
  const audioOnly = {
    ...source,
    streams: source.streams.map((s) => ({
      ...s,
      disposition: { attached_pic: s.type === "video" ? (1 as const) : (0 as const) }
    }))
  } as MediaSource
  vi.mocked(mediaApi.open).mockResolvedValueOnce({ cancelled: false, source: audioOnly })
  await act(async () => {
    await localMediaActions.open()
  })
  expect(useLocalExport.getState().tab).toBe("audio")
  render(<NativeMediaPlayer source={audioOnly} busy={false} />)
  expect(screen.getByLabelText(en["media.player"]).tagName).toBe("AUDIO")
  vi.mocked(mediaApi.getState).mockRejectedValueOnce(
    new Error("The original file changed. Open it again.")
  )
  await act(async () => {
    await localMediaActions.refresh()
  })
  expect(useLocalMedia.getState()).toMatchObject({
    source: null,
    position: 0,
    error: "The original file changed. Open it again."
  })
})

test("unsupported video codec with playable audio stays failed, GIF renders img preview, and outbound drag suppresses drop overlay", async () => {
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(0)
  useLocalMedia.setState({ source })
  const view = render(<NativeMediaPlayer source={source} busy={false} />)
  const player = screen.getByLabelText(en["media.player"]) as HTMLVideoElement
  await waitFor(() => expect(player.getAttribute("src")).toBe(grant.url))
  fireEvent.loadedMetadata(player)
  fireEvent.canPlay(player)
  fireEvent.playing(player)
  expect(screen.getByRole("alert").textContent).toBe(en["media.previewUnavailable"])
  view.unmount()

  // GIF input renders <img> instead of <video>
  const gifSource = {
    ...source,
    sourceId: "33333333-3333-4333-8333-333333333333",
    filename: "anim.gif",
    formatNames: ["gif"],
    streams: [{ ...source.streams[0], codec: "gif" }]
  } as MediaSource
  vi.mocked(mediaApi.preview).mockResolvedValueOnce({ ...grant, sourceId: gifSource.sourceId, mime: "image/gif" })
  const gifView = render(<NativeMediaPlayer source={gifSource} busy={false} />)
  const img = await screen.findByLabelText(en["media.player"])
  expect(img.tagName).toBe("IMG")
  gifView.unmount()

  // Outbound OS drag suppresses MediaPage inbound drop overlay
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(1920)
  useLocalMedia.setState({ source })
  useLocalExport.setState({
    snapshot: {
      revision: 5,
      preparing: false,
      plan: null,
      recoveryError: null,
      job: {
        jobId: "44444444-4444-4444-8444-444444444444",
        sourceId: source.sourceId,
        outputName: "out.mp4",
        outputBytes: 1024,
        state: "completed",
        progress: 100,
        error: null
      }
    }
  })
  render(
    <MemoryRouter initialEntries={["/media"]}>
      <MediaPage />
    </MemoryRouter>
  )
  const chip = await screen.findByTitle(en["media.dragToApp"])
  fireEvent.dragStart(chip)
  const main = document.querySelector("main")!
  fireEvent.dragOver(main, { dataTransfer: { types: ["Files"], dropEffect: "none" } })
  expect(screen.queryByText(en["media.dropOverlay"])).toBeNull()
  fireEvent.pointerUp(window)
})

test("FileDropPhysics dropzone, DynamicIsland floating status, and 1-click download-to-formatter navigation work end-to-end", async () => {
  vi.mocked(mediaApi.openDroppedFile).mockResolvedValueOnce({ cancelled: false, source })
  vi.mocked(mediaApi.openDownload).mockResolvedValueOnce({ cancelled: false, source })

  const view = render(
    <MemoryRouter initialEntries={["/media"]}>
      <LocalExportEvents />
      <WorkspaceDock />
      <Routes>
        <Route path="/" element={<div data-testid="home-stub" />} />
        <Route path="/media" element={<MediaPage />} />
      </Routes>
    </MemoryRouter>
  )

  // Dropping a file onto FileDropPhysics on /media plays physics drop + burst, then reveals workspace
  const dropSection = screen.getByLabelText(en["media.open"]).closest("section")!
  const droppedFile = new File(["video"], "clip.mp4", { type: "video/mp4" })
  fireEvent.drop(dropSection, {
    dataTransfer: { files: [droppedFile], types: ["Files"] }
  })
  await waitFor(() => expect(mediaApi.openDroppedFile).toHaveBeenCalledWith(droppedFile), {
    timeout: 2500
  })
  await waitFor(() => expect(screen.getAllByText("synthetic.mp4").length).toBeGreaterThan(0), {
    timeout: 2500
  })

  // Navigate back to Home while an export is running -> DynamicIsland renders in <aside>
  act(() => {
    useLocalExport.setState({
      snapshot: {
        revision: 10,
        preparing: false,
        plan: null,
        recoveryError: null,
        job: {
          jobId: "55555555-5555-4555-8555-555555555555",
          sourceId: source.sourceId,
          outputName: "discord-10mb.mp4",
          state: "running",
          progress: 64,
          etaSeconds: 5,
          error: null
        }
      }
    })
  })
  fireEvent.click(screen.getByRole("tab", { name: en["dock.downloader"] }))
  const island = await screen.findByText(/64%/)
  expect(island).toBeTruthy()
  expect(document.getElementById("cliply-local-export-island")).toBeTruthy()

  // Morph DynamicIsland to completed -> shows savings badge and drag-out chip
  act(() => {
    useLocalExport.setState({
      snapshot: {
        revision: 11,
        preparing: false,
        plan: null,
        recoveryError: null,
        job: {
          jobId: "55555555-5555-4555-8555-555555555555",
          sourceId: source.sourceId,
          outputName: "discord-10mb.mp4",
          sourceBytes: 52_428_800,
          outputBytes: 8_388_608,
          state: "completed",
          progress: 100,
          error: null
        }
      }
    })
  })
  await screen.findByText(/50\.0 MB → 8\.0 MB \(-84%\)/)
  fireEvent.dragStart(screen.getByTitle(en["media.dragToApp"]))
  expect(mediaApi.dragOutput).toHaveBeenCalledWith("55555555-5555-4555-8555-555555555555")

  // 1-click openDownloadAndNavigate transitions directly from Home to /media
  const handoff = await act(async () =>
    localMediaActions.openDownloadAndNavigate("dl-youtube-1")
  )
  expect(handoff.opened).toBe(true)
  await screen.findByRole("heading", { name: en["media.title"] })
  expect(mediaApi.openDownload).toHaveBeenCalledWith("dl-youtube-1")
  view.unmount()
})
