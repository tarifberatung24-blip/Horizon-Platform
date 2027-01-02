import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { historyGroup, ShellHistoryList } from "./shell-history"
import { setUnreadReplies } from "@/lib/notifications/unread-replies"
import { LanguageProvider } from "@/lib/i18n/language-context"

vi.mock("next/navigation", () => ({ usePathname: () => "/bg/dashboard", useRouter: () => ({}) }))

describe("chat history in the sidebar", () => {
  it("groups by day", () => {
    const now = new Date("2027-01-10T12:00:00")
    expect(historyGroup("2027-01-10T08:00:00", now)).toBe("today")
    expect(historyGroup("2027-01-09T23:00:00", now)).toBe("yesterday")
    expect(historyGroup("2027-01-05T12:00:00", now)).toBe("week")
    expect(historyGroup("2026-12-01T12:00:00", now)).toBe("older")
  })

  it("lists every conversation with a link that reopens it, and a new chat", () => {
    const html = renderToStaticMarkup(
      <LanguageProvider initialLocale="bg">
        <ShellHistoryList history={{ activeId: "c1", items: [{ id: "c1", title: "Молба за отпуск", at: new Date().toISOString() }] }} onNavigate={() => {}} />
      </LanguageProvider>,
    )
    expect(html).toContain("Нов разговор")
    expect(html).toContain("/bg/dashboard?case=c1")
    expect(html).toContain("Молба за отпуск")
    expect(html).toContain('aria-current="page"')
  })

  it("offers to remove a conversation only when the chat can do it", () => {
    const items = [{ id: "c1", title: "Молба за отпуск", at: new Date().toISOString() }]
    const render = (remove?: (id: string) => Promise<boolean>) =>
      renderToStaticMarkup(
        <LanguageProvider initialLocale="bg">
          <ShellHistoryList history={{ activeId: null, items, remove }} onNavigate={() => {}} />
        </LanguageProvider>,
      )
    expect(render(async () => true)).toContain('aria-label="Изтрий чата: Молба за отпуск"')
    expect(render()).not.toContain("Изтрий чата")
  })
})
