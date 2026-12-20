import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NotificationMailbox } from "./notification-mailbox"
import { LanguageProvider } from "@/lib/i18n/language-context"
import { controlTowerCopy } from "@/lib/control-tower/copy"

describe("NotificationMailbox inline variant (Control Tower card)", () => {
  it("renders a labelled trigger that opens the same inbox sheet", () => {
    const markup = renderToStaticMarkup(
      <LanguageProvider initialLocale="bg">
        <NotificationMailbox variant="inline" label="Всички известия" triggerClassName="btn" />
      </LanguageProvider>,
    )
    expect(markup).toContain('data-testid="notification-mailbox-trigger"')
    expect(markup).toContain('aria-haspopup="dialog"')
    expect(markup).toContain("Всички известия")
    expect(markup).toContain('class="btn"')
  })

  it("has Bulgarian and German card text", () => {
    expect(controlTowerCopy.bg.notificationsHeading).toBe("Известия")
    expect(controlTowerCopy.bg.notificationsOpenAll).toBe("Всички известия")
    expect(controlTowerCopy.de.notificationsOpenAll).toBe("Alle Benachrichtigungen")
  })
})
