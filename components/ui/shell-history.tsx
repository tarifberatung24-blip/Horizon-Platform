"use client"

/** The chat's conversation history, shown in the workspace sidebar. The chat publishes it; the shell draws it. */
import { createContext, useContext } from "react"
import Link from "next/link"
import { SquarePen } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { useUnreadReplies } from "@/lib/notifications/unread-replies"
import { cn } from "@/lib/utils"

export type ShellHistory = { items: Array<{ id: string; title: string; at: string }>; activeId: string | null }

export const ShellHistoryContext = createContext<((history: ShellHistory | null) => void) | null>(null)

export const useShellHistory = () => useContext(ShellHistoryContext)

type Group = "today" | "yesterday" | "week" | "older"

export function historyGroup(at: string, now: Date): Group {
  const day = (date: Date) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000)
  const age = day(now) - day(new Date(at))
  return age <= 0 ? "today" : age === 1 ? "yesterday" : age < 7 ? "week" : "older"
}

const row = "flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm text-[color:var(--text)] transition-colors hover:bg-[var(--chip-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"

export function ShellHistoryList({ history, onNavigate }: { history: ShellHistory; onNavigate: () => void }) {
  const { locale, t } = useLanguage()
  const copy = t.chat.history
  const now = new Date()
  const unread = useUnreadReplies()
  const groups = (["today", "yesterday", "week", "older"] as const)
    .map((group) => ({ group, items: history.items.filter((item) => historyGroup(item.at, now) === group) }))
    .filter((entry) => entry.items.length > 0)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* A full load, so nothing of the open conversation is carried into the new one. */}
      <a href={localizedPath("/dashboard", locale)} className={cn(row, "border border-[color:var(--glass-border)] font-semibold")}>
        <SquarePen className="size-4 shrink-0" aria-hidden="true" />
        {copy.new}
      </a>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {groups.map(({ group, items }) => (
          <section key={group}>
            <h2 className="px-3 pt-3 pb-1 text-xs font-medium text-[color:var(--text-muted)]">{copy[group]}</h2>
            <ul>
              {items.map((item) => {
                const href = `${localizedPath("/dashboard", locale)}?case=${item.id}`
                const count = unread.filter((reply) => reply.caseId === item.id).length
                const props = { onClick: onNavigate, "aria-current": item.id === history.activeId ? ("page" as const) : undefined, className: cn(row, item.id === history.activeId && "bg-[var(--chip-hover)] font-medium") }
                const label = <span className="truncate">{item.title}</span>
                return (
                  <li key={item.id}>
                    {count ? (
                      // A full load: the answer arrived after this screen was drawn.
                      <a href={href} {...props}>
                        {label}
                        <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
                          {count}
                          <span className="sr-only"> {t.officeReply.unread}</span>
                        </span>
                      </a>
                    ) : (
                      <Link href={href} {...props}>{label}</Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
