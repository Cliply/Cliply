// @vitest-environment jsdom
//
// the one place the cookie dialog is offered before anything has gone wrong
//
// the other two routes both need a failure first: the menu item, which you have
// to go looking for, and the toast on a blocked download. This line sits in the
// chrome and is the only pre-emptive one, so it is worth a test that it still
// opens the thing it advertises.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { useAppStore } from "@/lib/stores/store"
import { useCookieStore } from "@/lib/stores/cookieStore"
import { en } from "@/lib/i18n/en"
import { ru } from "@/lib/i18n/ru"
import { useLocale } from "@/lib/i18n"
import { systemApi } from "@/lib/api"

vi.mock("@/lib/api", () => ({
  updaterApi: { checkForUpdates: vi.fn() },
  systemApi: {
    openExternal: vi.fn().mockResolvedValue(true),
    getDiagnostics: vi.fn().mockResolvedValue(null)
  }
}))
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() })
}))
// the hero pulls in the whole search stack, none of which this is about
vi.mock("./SearchCard", () => ({ SearchCard: () => <div /> }))
// renders the labels rather than a blank div: a test asserting an item is
// absent is worthless against a mock that never rendered any item at all
vi.mock("@/components/ui/menu-vertical", () => ({
  MenuVertical: ({
    menuItems
  }: {
    menuItems: { label: string; href?: string; onClick?: () => void }[]
  }) => (
    <div>
      {menuItems.map((item) => (
        <span
          key={item.label}
          data-testid="menu-item"
          data-href={item.href}
          onClick={item.onClick}
        >
          {item.label}
        </span>
      ))}
    </div>
  )
}))
vi.mock("@/components/ui/mode-toggle", () => ({ ModeToggle: () => <div /> }))
vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/" }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>
}))

beforeEach(() => {
  useCookieStore.setState({ isOpen: false })
  useAppStore.getState().setSelectedPlatform("youtube")
})

afterEach(cleanup)

test("the home invite opens Discord through the browser bridge", async () => {
  const { HeroSection } = await import("./HeroSection")
  render(<HeroSection />)

  fireEvent.click(screen.getByRole("link", { name: "come chat on discord" }))
  expect(systemApi.openExternal).toHaveBeenLastCalledWith(
    "https://discord.gg/kjhtgYFFbh"
  )
})

describe("the line in the top chrome", () => {
  test("names the problem the user actually has", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(screen.getByText(/having trouble with downloads/i)).toBeTruthy()
  })

  test("opens the cookie dialog rather than a browser", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(useCookieStore.getState().isOpen).toBe(false)
    screen.getByText(/having trouble with downloads/i).click()

    expect(useCookieStore.getState().isOpen).toBe(true)
  })
})

// the passive donate ask. it never interrupts, so the only thing that can go
// wrong is it quietly disappearing in a refactor and nobody noticing
describe("the donate line", () => {
  test("says who is on the other end, and links out", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    // two lines: the reason, then the ask
    expect(
      screen.getByText(/just one guy tries to keep it running/i)
    ).toBeTruthy()
    expect(screen.getByText(/if it's useful/i)).toBeTruthy()

    const link = screen.getByText("buy me a coffee")
    expect(link.getAttribute("href")).toBe("https://buymeacoffee.com/itssdevk")
  })
})

// navigation is one column now. github and disclaimer used to sit in a row
// along the bottom edge, which put four links in two opposite corners
describe("the menu", () => {
  test("carries all five, in order, and feedback opens PopoverForm", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(
      screen.getAllByTestId("menu-item").map((node) => node.textContent)
    ).toEqual(["about", "feedback", "update", "donate", "github"])

    fireEvent.click(screen.getByText("feedback"))
    expect(await screen.findByRole("dialog", { name: "Feedback" })).toBeTruthy()
  })

  // two doors to the same room made the menu longer for nothing, once the line
  // in the top chrome started offering it to people who would never go looking
  test("no longer carries its own cookies entry", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(screen.queryByText("cookies")).toBeNull()
  })

  test("github and about point where they say", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    const hrefs = Object.fromEntries(
      screen
        .getAllByTestId("menu-item")
        .map((node) => [node.textContent, node.getAttribute("data-href")])
    )

    expect(hrefs.github).toBe("https://github.com/Cliply/Cliply/")
    // the label changed, the route did not
    expect(hrefs.about).toBe("/disclaimer")
  })
})

// every test above renders english, because jsdom reports en-US and that is
// what an english user still sees. this is the other half
describe("in russian", () => {
  afterEach(() => useLocale.setState({ locale: "en" }))

  const pressed = () => ({
    en: screen.getByText("en").getAttribute("aria-pressed"),
    ru: screen.getByText("ru").getAttribute("aria-pressed")
  })

  test("the hero speaks it when the machine already does", async () => {
    useLocale.setState({ locale: "ru" })
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(screen.getByText(new RegExp(ru["hero.tagline"]))).toBeTruthy()
    expect(pressed()).toEqual({ en: "false", ru: "true" })
  })

  // clicked rather than pre-set, and in both directions: setting the store
  // before the first render would still pass with `useT`'s subscription torn
  // out, or with the toggle wired to nothing
  test("the toggle switches a mounted hero, and switches it back", async () => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)

    expect(screen.getByText(new RegExp(en["hero.tagline"]))).toBeTruthy()

    fireEvent.click(screen.getByText("ru"))

    expect(screen.getByText(new RegExp(ru["hero.tagline"]))).toBeTruthy()
    expect(screen.queryByText(new RegExp(en["hero.tagline"]))).toBeNull()
    expect(pressed()).toEqual({ en: "false", ru: "true" })

    fireEvent.click(screen.getByText("en"))

    expect(screen.getByText(new RegExp(en["hero.tagline"]))).toBeTruthy()
    expect(pressed()).toEqual({ en: "true", ru: "false" })
  })
})

test.each(["instagram", "pinterest", "tiktok"] as const)(
  "cookie hint follows the selected platform and stays hidden on %s",
  async (platform) => {
    const { HeroSection } = await import("./HeroSection")
    render(<HeroSection />)
    expect(
      screen.getByRole("button", { name: en["hero.cookieHint"] })
    ).toBeTruthy()
    act(() => useAppStore.getState().setSelectedPlatform(platform))
    expect(
      screen.queryByRole("button", { name: en["hero.cookieHint"] })
    ).toBeNull()
    expect(useCookieStore.getState().isOpen).toBe(false)
    act(() => useAppStore.getState().setSelectedPlatform("youtube"))
    fireEvent.click(screen.getByRole("button", { name: en["hero.cookieHint"] }))
    expect(useCookieStore.getState().isOpen).toBe(true)
  }
)
