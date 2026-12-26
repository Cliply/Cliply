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

describe("WorkspaceDock (2-item MacBook zoom dock)", () => {
  test("renders strictly the 2 primary modes (Download & Format) with visible labels and active state", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    const links = screen.getAllByRole("link")
    expect(links).toHaveLength(2)
    expect(
      screen.getByRole("link", { name: "Download" }).getAttribute("aria-current")
    ).toBe("page")
    expect(
      screen.getByRole("link", { name: "Format" }).getAttribute("aria-current")
    ).toBeNull()

    unmount()

    render(
      <MemoryRouter initialEntries={["/media"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("link", { name: "Format" }).getAttribute("aria-current")
    ).toBe("page")
    expect(
      screen.getByRole("link", { name: "Download" }).getAttribute("aria-current")
    ).toBeNull()
  })

  test("switches hover hint on Format when a local media file is already open", () => {
    useLocalMedia.setState({
      source: { sourceId: "src-1", filename: "clip.mp4" } as never
    })

    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    expect(screen.getByText("Return to formatter")).toBeTruthy()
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

    const trigger = screen.getByRole("button", { name: "send feedback" })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")

    fireEvent.click(trigger)

    const dialog = await screen.findByRole("dialog", { name: "Feedback" })
    expect(dialog).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Bug" }))
    expect(
      screen.getByRole("button", { name: "Bug" }).getAttribute("aria-pressed")
    ).toBe("true")

    const textarea = screen.getByLabelText("Share an idea or report an issue")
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

    expect(await screen.findByText("Draft ready on GitHub")).toBeTruthy()
  })

  test("dismisses cleanly when Escape is pressed", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <QuickFeedbackPopover />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole("button", { name: "send feedback" }))
    expect(await screen.findByRole("dialog", { name: "Feedback" })).toBeTruthy()

    fireEvent.keyDown(window, { key: "Escape" })

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Feedback" })).toBeNull()
    })
  })
})
