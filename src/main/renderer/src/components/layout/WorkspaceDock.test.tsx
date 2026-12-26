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
import { useLocale } from "@/lib/i18n"
import { useDownloadsStore } from "@/lib/stores/downloadsStore"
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
  useDownloadsStore.setState({ panelOpen: false, rows: [] })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("WorkspaceDock & DockNav", () => {
  test("marks the active route item with aria-current='page' and updates across routes", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("link", { name: "Downloader" }).getAttribute("aria-current")
    ).toBe("page")
    expect(
      screen.getByRole("link", { name: "Formatter" }).getAttribute("aria-current")
    ).toBeNull()

    unmount()

    render(
      <MemoryRouter initialEntries={["/media"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("link", { name: "Formatter" }).getAttribute("aria-current")
    ).toBe("page")
    expect(
      screen.getByRole("link", { name: "Downloader" }).getAttribute("aria-current")
    ).toBeNull()
  })

  test("toggles the downloads panel and carries data-downloads-toggle + active badge", () => {
    useDownloadsStore.setState({
      panelOpen: false,
      rows: [
        {
          downloadId: "dl-1",
          title: "Clip 1",
          status: "downloading",
          progress: 40,
          platform: "youtube",
          mode: "video",
          startedAt: Date.now()
        } as never
      ]
    })

    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    const downloadsButton = screen.getByRole("button", { name: /Downloads/ })
    expect(downloadsButton.hasAttribute("data-downloads-toggle")).toBe(true)
    expect(downloadsButton.getAttribute("aria-expanded")).toBe("false")
    expect(downloadsButton.textContent).toContain("1")

    fireEvent.click(downloadsButton)
    expect(useDownloadsStore.getState().panelOpen).toBe(true)
    expect(downloadsButton.getAttribute("aria-expanded")).toBe("true")
  })
})

describe("QuickFeedbackPopover (PopoverForm)", () => {
  test("opens, switches Idea vs Bug, submits via Cmd+Enter to GitHub draft, and shows success state", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    render(
      <MemoryRouter initialEntries={["/media"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    const trigger = screen.getByRole("button", { name: "Feedback" })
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
      expect.stringContaining("Screen | `/media`")
    )

    expect(await screen.findByText("Draft ready on GitHub")).toBeTruthy()
  })

  test("dismisses cleanly when Escape is pressed", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorkspaceDock />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole("button", { name: "Feedback" }))
    expect(await screen.findByRole("dialog", { name: "Feedback" })).toBeTruthy()

    fireEvent.keyDown(window, { key: "Escape" })

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Feedback" })).toBeNull()
    })
  })
})
