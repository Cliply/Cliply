// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { systemApi } from "@/lib/api"
import { QuickFeedbackPopover } from "@/components/feedback/QuickFeedbackPopover"
import { useLocale } from "@/lib/i18n"
import { useLocalExport } from "@/lib/stores/localExportStore"
import { useLocalMedia } from "@/lib/stores/localMediaStore"
import { WorkspaceDock } from "./WorkspaceDock"

vi.mock("@/lib/api", () => ({
  systemApi: {
    openExternal: vi.fn().mockResolvedValue(true),
    getDiagnostics: vi.fn().mockResolvedValue({
      appVersion: "0.4.2",
      electronVersion: "35.0.0",
      platform: "darwin",
      osRelease: "24.3.0",
      arch: "arm64",
      ffmpegAvailable: true,
      ytDlpVersion: "2026.12.01"
    })
  }
}))

beforeEach(() => {
  useLocale.setState({ locale: "en" })
  useLocalMedia.setState({ source: null, busy: false, error: null })
  useLocalExport.setState({ pending: false })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("WorkspaceDock (Sketch Tabs workspace switcher)", () => {
  test("renders strictly the 2 primary modes (Download & Format) with sketch underline and active tab state", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    const tabs = screen.getAllByRole("tab")
    expect(tabs).toHaveLength(2)
    expect(
      screen.getByRole("tab", { name: "download" }).getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen.getByRole("tab", { name: "format" }).getAttribute("aria-selected")
    ).toBe("false")

    unmount()

    render(
      <MemoryRouter initialEntries={["/media"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("tab", { name: "format" }).getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen.getByRole("tab", { name: "download" }).getAttribute("aria-selected")
    ).toBe("false")
  })

  test("hides on active detail sub-views, and stays visible on Home even if showMediaDetails is stale after reset or platform switch", async () => {
    const { useAppStore } = await import("@/lib/stores/store")
    const { useYouTubeStore } = await import("@/lib/stores/youtubeStore")
    const { useInstagramStore } = await import("@/lib/stores/instagramStore")

    // Active YouTube detail view (showMediaDetails + videoInfo loaded) -> hidden
    useYouTubeStore.setState({
      videoInfo: {
        title: "Sample",
        duration: 30,
        duration_string: "0:30",
        uploader: "Channel",
        quality_tiers: [],
        audio_tracks: []
      }
    })
    useAppStore.setState({ selectedPlatform: "youtube", showMediaDetails: true })

    const { rerender } = render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )
    expect(screen.queryByRole("tablist")).toBeNull()

    // Resetting videoInfo (coming back from YouTube video download) or switching from Instagram -> YouTube
    // with no YouTube video loaded renders HeroSection, so WorkspaceDock MUST remain visible!
    act(() => {
      useYouTubeStore.getState().reset()
      useInstagramStore.setState({
        info: {
          title: "Reel",
          thumbnail: "",
          duration: 15,
          duration_string: "0:15",
          uploader: "user"
        }
      })
      useAppStore.setState({ selectedPlatform: "youtube", showMediaDetails: true })
    })
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )
    expect(screen.getAllByRole("tab")).toHaveLength(2)

    useInstagramStore.getState().reset()
    useYouTubeStore.getState().reset()
    useAppStore.setState({ selectedPlatform: "youtube", showMediaDetails: false })
  })
})

describe("QuickFeedbackPopover (inline PopoverForm)", () => {
  test("opens from inline 'send feedback', switches Idea vs Bug, submits via Cmd+Enter, and shows success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    render(
      <MemoryRouter initialEntries={["/"]}>
        <QuickFeedbackPopover />
      </MemoryRouter>
    )

    const trigger = screen.getByRole("button", { name: "feedback" })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")

    fireEvent.click(trigger)

    const dialog = await screen.findByRole("dialog", { name: "feedback" })
    expect(dialog).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "bug" }))
    expect(
      screen.getByRole("button", { name: "bug" }).getAttribute("aria-pressed")
    ).toBe("true")

    const textarea = screen.getByLabelText("share an idea or report an issue")
    fireEvent.change(textarea, {
      target: { value: "WebM audio preview muted on first frame" }
    })

    await act(async () => {
      fireEvent.keyDown(textarea, { key: "Enter", metaKey: true })
    })

    await waitFor(() => {
      expect(systemApi.openExternal).toHaveBeenCalledTimes(1)
    })

    const openedUrl = vi.mocked(systemApi.openExternal).mock.calls[0]?.[0] ?? ""
    expect(openedUrl).toContain("https://github.com/Cliply/Cliply/issues/new?")
    expect(openedUrl).toContain("labels=bug")
    expect(openedUrl).toContain("WebM+audio+preview+muted")
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("Screen | `/`")
    )

    expect(await screen.findByText("draft ready on github")).toBeTruthy()
  })

  test("dismisses cleanly when Escape is pressed", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <QuickFeedbackPopover />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole("button", { name: "feedback" }))
    expect(await screen.findByRole("dialog", { name: "feedback" })).toBeTruthy()

    fireEvent.keyDown(window, { key: "Escape" })

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "feedback" })).toBeNull()
    })
  })
})
