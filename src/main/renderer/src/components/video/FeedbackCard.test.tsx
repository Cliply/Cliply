// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"
import { systemApi } from "@/lib/api"
import { useLocale } from "@/lib/i18n"
import { FeedbackCard } from "./FeedbackCard"

vi.mock("@/lib/api", () => ({ systemApi: { openExternal: vi.fn() } }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  useLocale.setState({ locale: "en" })
})

test.each([
  ["en", "join discord", "buy me a coffee"],
  ["ru", "в discord", "угостить кофе"]
] as const)(
  "%s offers Discord and Buy me a coffee through the browser bridge",
  (locale, join, donate) => {
    useLocale.setState({ locale })
    render(<FeedbackCard />)

    fireEvent.click(screen.getByRole("link", { name: join }))
    expect(systemApi.openExternal).toHaveBeenLastCalledWith(
      "https://discord.gg/kjhtgYFFbh"
    )
    fireEvent.click(screen.getByRole("link", { name: donate }))
    expect(systemApi.openExternal).toHaveBeenLastCalledWith(
      "https://buymeacoffee.com/itssdevk"
    )
  }
)
