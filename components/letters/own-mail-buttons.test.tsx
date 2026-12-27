import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const device = vi.hoisted(() => ({ phone: false }))
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>()
  return { ...react, useSyncExternalStore: () => device.phone }
})

import { getDictionary } from "@/lib/i18n/dictionaries"
import { LanguageProvider } from "@/lib/i18n/language-context"
import { OwnMailButtons } from "./own-mail-buttons"

const copy = getDictionary("bg").ownMail
const render = (disabled = false) => renderToStaticMarkup(
  <LanguageProvider initialLocale="bg">
    <OwnMailButtons to="test@example.org" subject="Heizung" body="Guten Tag" disabled={disabled} />
  </LanguageProvider>,
)

describe("OwnMailButtons", () => {
  beforeEach(() => { device.phone = false })

  it.each([false, true])("offers Gmail beside the mail app (phone: %s)", (phone) => {
    device.phone = phone
    const html = render()
    expect(html).toContain("mailto:test@example.org")
    expect(html).toContain("https://mail.google.com/mail/?view=cm")
    expect(html).toContain(copy.gmail)
  })

  it("shows both buttons without a link until the letter is ready", () => {
    const html = render(true)
    expect(html).toContain(copy.gmail)
    expect(html).not.toContain("mail.google.com")
    expect(html).not.toContain("mailto:")
  })
})
