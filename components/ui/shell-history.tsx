"use client"

/** The chat's conversation history, shown in the workspace sidebar. The chat publishes it; the shell draws it. */
import { createContext, useContext, useState } from "react"
import Link from "next/link"
import { SquarePen, Trash2 } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { useUnreadReplies } from "@/lib/notifications/unread-replies"
import { cn } from "@/lib/utils"

export type ShellHistory = { items: Array<{ id: string; title: string; at: string }>; activeId: string | null; remove?: (id: string) => Promise<boolean> }

export const ShellHistoryContext = createContext<((history: ShellHistory | null) => void) | null>(null)

export const useShellHistory = () => useContext(ShellHistoryContext)

type Group = "today" | "yesterday" | "week" | "older"

export function historyGroup(at: string, now: Date): Group {
  const day = (date: Date) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000)
  const age = day(now) - day(new Date(at))
  return age <= 0 ? "today" : age === 1 ? "yesterday" : age < 7 ? "week" : "older"
}

const row = "flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl px-3 text-sm text-[color:var(--text)] transition-colors hover:bg-[var(--chip-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"

export function ShellHistoryList({ history, onNavigate }: { history: ShellHistory; onNavigate: () => void }) {
  const { locale, t } = useLanguage()
  const copy = t.chat.history
  const now = new Date()
  const unread = useUnreadReplies()
  /** The row that asks before it is removed. */
  const [asking, setAsking] = useState<{ id: string; failed?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const remove = async (id: string) => {
    setBusy(true)
    const done = await history.remove?.(id)
    setBusy(false)
    setAsking(done ? null : { id, failed: true })
  }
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
                    {asking?.id === item.id ? (
                      <div role="group" aria-label={item.title} className="rounded-xl bg-[var(--chip-hover)] px-3 py-2 text-sm text-[color:var(--text)]">
                        <p className="truncate font-medium">{item.title}</p>
                        <p role="status">{asking.failed ? copy.removeFailed : copy.removeAsk}</p>
                        <div className="mt-1 flex gap-2">
                          <button type="button" disabled={busy} onClick={() => void remove(item.id)} className="min-h-11 flex-1 rounded-full bg-[var(--accent)] px-3 font-semibold text-white focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50">{copy.removeYes}</button>
                          <button type="button" disabled={busy} onClick={() => setAsking(null)} className="min-h-11 flex-1 rounded-full border border-[color:var(--glass-border)] px-3 font-semibold focus-visible:ring-2 focus-visible:ring-[var(--accent)]">{copy.removeNo}</button>
                        </div>
                      </div>
                    ) : (
                    <div className="group flex items-center gap-1">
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
                    {history.remove ? (
                      // Always there on touch screens; with a mouse it shows on the row it belongs to.
                      <button type="button" onClick={() => setAsking({ id: item.id })} aria-label={`${copy.remove}: ${item.title}`} title={copy.remove} className="grid size-11 shrink-0 place-items-center rounded-xl text-[color:var(--text-muted)] hover:bg-[var(--chip-hover)] hover:text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:opacity-100 focus-visible:outline-none group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    </div>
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
