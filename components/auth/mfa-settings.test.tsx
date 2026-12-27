import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { MfaSettings } from "./mfa-settings"
import { LanguageProvider } from "@/lib/i18n/language-context"

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { mfa: { listFactors: () => new Promise(() => {}) } } }),
}))

function render(locale: "de" | "bg") {
  return renderToStaticMarkup(
    <LanguageProvider initialLocale={locale}>
      <MfaSettings />
    </LanguageProvider>,
  )
}

describe("MfaSettings", () => {
  it("renders the loading state as an accessible status without the old paper style", () => {
    const de = render("de")
    expect(de).toContain('role="status"')
    expect(de).toContain("Wird geladen…")
    expect(de).not.toContain("paper")

    const bg = render("bg")
    expect(bg).toContain("Зареждане…")
  })
})
