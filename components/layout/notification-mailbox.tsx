"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { BarChart3, Bell, CalendarClock, ChevronDown, Mail, MailX, Sparkles, Trophy } from "lucide-react"

import { BrandText } from "@/components/brand/horizon-wordmark"
import {
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useLanguage } from "@/lib/i18n/language-context"
import { inboxCopy, renderNotification } from "@/lib/notifications/copy"
import type { NotificationKind } from "@/lib/notifications/rules"
import { announceEmailReminders, onEmailReminders } from "@/lib/notifications/email-preference"
import type { UnreadReply } from "@/lib/horizon/inbound/unread"
import { setUnreadReplies, useUnreadReplies } from "@/lib/notifications/unread-replies"
import { localizedPath } from "@/lib/i18n/routing"

export type InboxNotification = {
  id: string
  kind: NotificationKind
  payload: Record<string, unknown> | null
  created_at: string
  read_at: string | null
}

export type NotificationMailboxProps = {
  /** Override for the button text/tooltip (the sidebar renders it as a labeled item). */
  label?: string
  /**
   * "menu" is the labelled sidebar row; "icon" is the round header bell of the
   * light workspace shell. Both open the same inbox.
   */
  variant?: "menu" | "icon" | "inline"
  /** Classes of the "inline" trigger button (Control Tower card). */
  triggerClassName?: string
}

const icons: Record<NotificationKind, typeof Bell> = {
  first_win: Trophy,
  report_monthly: BarChart3,
  inactive_nudge: Sparkles,
  deadline_30: CalendarClock,
  deadline_7: CalendarClock,
  letter_deadline_7: CalendarClock,
  letter_deadline_2: CalendarClock,
  letter_deadline_0: CalendarClock,
  letter_deadline_missed: CalendarClock,
}

/** How often an open page looks for a new office answer. */
const POLL_MS = 60_000

type InboxResponse = {
  replies?: UnreadReply[]
  items?: InboxNotification[]
  emailEnabled?: boolean
}

/** Compact workspace mailbox. Messages stay collapsed until the user asks to read one. */
export function NotificationMailbox({ label, variant = "menu", triggerClassName }: NotificationMailboxProps = {}) {
  const { locale, t } = useLanguage()
  const replies = useUnreadReplies()
  const copy = inboxCopy[locale]
  const de = locale === "de"
  const buttonLabel = label ?? copy.title
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<InboxNotification[]>([])
  const [emailEnabled, setEmailEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" })
      if (!response.ok) throw new Error("mailbox")
      const data = (await response.json()) as InboxResponse
      setItems(Array.isArray(data.items) ? data.items : [])
      setEmailEnabled(data.emailEnabled === true)
      setUnreadReplies(Array.isArray(data.replies) ? data.replies : [])
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return
      const response = await fetch("/api/notifications?poll=1", { cache: "no-store" }).catch(() => null)
      if (!response?.ok) return
      const data = (await response.json().catch(() => null)) as InboxResponse | null
      if (Array.isArray(data?.replies)) setUnreadReplies(data.replies)
    }
    const timer = setInterval(() => void check(), POLL_MS)
    const onVisible = () => void check()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])

  // The switch next to a deadline changes the same setting.
  useEffect(() => onEmailReminders(setEmailEnabled), [])

  async function patch(body: Record<string, unknown>) {
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return response.ok
  }

  async function markRead(id?: string) {
    const previous = items
    const stamp = new Date().toISOString()
    setItems((current) => current.map((item) => (!id || item.id === id) && !item.read_at ? { ...item, read_at: stamp } : item))
    if (!(await patch(id ? { action: "read", id } : { action: "read" }))) setItems(previous)
  }

  async function toggleEmail() {
    setBusy(true)
    const next = !emailEnabled
    if (await patch({ action: "email", enabled: next })) announceEmailReminders(next)
    setBusy(false)
  }

  const unreadItems = items.filter((item) => !item.read_at).length
  const unread = unreadItems + replies.length
  const dateFormat = new Intl.DateTimeFormat(locale === "bg" ? "bg-BG" : "de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })

  return (
    <>
      {variant === "inline" ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={triggerClassName}
          data-testid="notification-mailbox-trigger"
        >
          <span className="inline-flex items-center gap-2">
            <Bell className="size-4" aria-hidden="true" />
            {buttonLabel}
          </span>
          {unread > 0 ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{unread > 99 ? "99+" : unread}</span> : null}
        </button>
      ) : variant === "icon" ? (
        <button
          type="button"
          aria-label={buttonLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="relative grid size-10 place-items-center rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] text-[color:var(--text)] transition-colors duration-200 hover:bg-[var(--chip-hover)]"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </button>
      ) : (
        <SidebarMenuItem>
          <SidebarMenuButton
            type="button"
            tooltip={buttonLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Bell aria-hidden="true" />
            <span>{buttonLabel}</span>
          </SidebarMenuButton>
          {unread > 0 ? (
            <SidebarMenuBadge className="rounded-full bg-red-600 text-white group-data-[collapsible=icon]:right-0 group-data-[collapsible=icon]:top-0 group-data-[collapsible=icon]:flex! group-data-[collapsible=icon]:size-4 group-data-[collapsible=icon]:min-w-4 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:text-[9px]">
              {unread > 99 ? "99+" : unread}
            </SidebarMenuBadge>
          ) : null}
        </SidebarMenuItem>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-md" aria-describedby={undefined}>
          <SheetHeader className="border-b border-border pr-14">
            <SheetTitle className="flex items-center gap-2 text-lg font-semibold">
              <Bell className="size-5 text-primary" aria-hidden="true" />
              {copy.title}
              {unread > 0 ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{unread}</span> : null}
            </SheetTitle>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {unreadItems > 0 ? (
              <button type="button" onClick={() => void markRead()} className="mb-2 min-h-10 text-sm font-medium text-primary underline-offset-4 hover:underline">
                {copy.markAll}
              </button>
            ) : null}

            {replies.length ? (
              <ul className="divide-y divide-border">
                {replies.map((reply) => (
                  <li key={reply.messageId}>
                    {/* A full load, so the chat shows the answer that has just arrived. */}
                    <a href={`${localizedPath("/dashboard", locale)}?case=${reply.caseId}`} className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 hover:bg-muted/50">
                      <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                        <Mail className="size-4" aria-hidden="true" />
                        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-red-600 ring-2 ring-popover" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{t.officeReply.title.replace("{name}", reply.name)}</span>
                        <time className="mt-0.5 block text-xs text-muted-foreground" dateTime={reply.at}>{dateFormat.format(new Date(reply.at))}</time>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}

            {loading ? <p className="py-8 text-sm text-muted-foreground">{de ? "Nachrichten werden geladen…" : "Съобщенията се зареждат…"}</p> : null}
            {failed ? (
              <div className="py-8 text-sm text-muted-foreground">
                <p>{de ? "Das Postfach konnte nicht geladen werden." : "Пощенската кутия не можа да се зареди."}</p>
                <button type="button" onClick={() => void load()} className="mt-3 font-semibold text-primary underline-offset-4 hover:underline">
                  {de ? "Erneut versuchen" : "Опитай отново"}
                </button>
              </div>
            ) : null}
            {!loading && !failed && items.length === 0 && !replies.length ? <p className="py-8 text-sm text-muted-foreground"><BrandText text={copy.empty} /></p> : null}

            {!loading && !failed && items.length > 0 ? (
              <ul className="divide-y divide-border">
                {items.map((item) => {
                  const Icon = icons[item.kind] ?? Bell
                  const rendered = renderNotification(item.kind, item.payload ?? {}, locale)
                  const isUnread = !item.read_at
                  return (
                    <li key={item.id} className="py-1">
                      <details className="group" onToggle={(event) => {
                        if (event.currentTarget.open && isUnread) void markRead(item.id)
                      }}>
                        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-3 marker:hidden hover:bg-muted/50">
                          <span className={`relative grid size-9 shrink-0 place-items-center rounded-full ${isUnread ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                            <Icon className="size-4" aria-hidden="true" />
                            {isUnread ? <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-red-600 ring-2 ring-popover" aria-hidden="true" /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-sm ${isUnread ? "font-bold" : "font-medium"}`}><BrandText text={rendered.title} /></span>
                            <time className="mt-0.5 block text-xs text-muted-foreground" dateTime={item.created_at}>{dateFormat.format(new Date(item.created_at))}</time>
                          </span>
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <div className="pb-4 pl-14 pr-2">
                          <div className="space-y-1 text-sm leading-6 text-muted-foreground">
                            {rendered.body.split("\n").map((line) => <p key={line}><BrandText text={line} /></p>)}
                          </div>
                          <Link href={rendered.href} onClick={() => setOpen(false)} className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
                            {rendered.cta}
                          </Link>
                        </div>
                      </details>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>

          <div className="border-t border-border p-4">
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              {emailEnabled ? <Mail className="size-4 shrink-0 text-primary" aria-hidden="true" /> : <MailX className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
              <span className="flex-1">{copy.emailLabel}</span>
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={emailEnabled} disabled={busy} onChange={() => void toggleEmail()} />
            </label>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
