"use client"

import { useEffect, useRef, useState } from "react"
import { SendHorizontal } from "lucide-react"
import { DeskPageHeader, PillButton, deskRail, glassSurface } from "@/components/ui/desk"
import { PhoneCallCard, type PhoneCard } from "@/components/phone/phone-call-card"
import { chooseOfferedTime, preparePhoneCall } from "@/lib/horizon/phone/actions"
import { matchOffer, type PhoneReportView } from "@/lib/horizon/phone/job"
import type { PhoneOverview } from "@/lib/horizon/phone/service"
import { useLanguage } from "@/lib/i18n/language-context"
import { cn } from "@/lib/utils"

type Item = { id: string } & ({ text: string; from: "user" | "agent" } | { card: PhoneCard; label?: string })

/** The phone consultant's own page: a chat with it. Tasks are typed, calls and reports come as messages. */
export function CallsView({ available, overview }: { available: boolean; overview: PhoneOverview }) {
  const { locale, t } = useLanguage()
  const copy = t.phoneCall
  const [items, setItems] = useState<Item[]>(() => {
    const day = new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { timeZone: "Europe/Berlin", dateStyle: "medium" })
    return [
      // Oldest first, as in a chat.
      ...[...overview.reports].reverse().map((report): Item => ({ id: report.callId, label: `${report.callee} · ${day.format(new Date(report.createdAt))}`, card: { step: "done", caseId: report.caseId, report } })),
      ...overview.pending.map((call): Item => ({ id: call.callId, card: { step: "calling", caseId: call.caseId, call } })),
    ]
  })
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  // The newest report that still waits for a choice, so the answer can be typed.
  const open = useRef<{ caseId: string; report: PhoneReportView } | null>(
    overview.reports.map((report) => ({ caseId: report.caseId, report })).find(({ report }) => report.offers.length) ?? null,
  )
  const counter = useRef(0)
  const end = useRef<HTMLDivElement | null>(null)
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) end.current?.scrollIntoView({ block: "nearest" })
  }, [items])

  const add = (item: { text: string; from: "user" | "agent" } | { card: PhoneCard }) => setItems((list) => [...list, { id: `n${counter.current++}`, ...item }])
  const say = (text: string) => add({ from: "agent", text })

  async function send() {
    const message = draft.trim()
    if (!message || busy) return
    setDraft("")
    setBusy(true)
    sent.current = true
    add({ from: "user", text: message })
    const offered = open.current
    const chosen = offered ? matchOffer(message, offered.report.offers) : null
    if (offered && chosen) {
      const result = await chooseOfferedTime({ caseId: offered.caseId, callId: offered.report.callId, choice: { date: chosen.date, time: chosen.time }, locale }).catch(() => null)
      if (result?.status === "started") {
        open.current = null
        add({ card: { step: "calling", caseId: result.caseId, call: result.call } })
      } else say(copy.problems[result?.status ?? "not_saved"])
    } else {
      const preview = available ? await preparePhoneCall({ task: message, caseId: null }).catch(() => null) : null
      if (preview) add({ card: { step: "ask", task: message, preview } })
      else say(copy.problems.unavailable)
    }
    setBusy(false)
  }

  const bubble = "max-w-[85%] rounded-[var(--radius)] px-4 py-3 text-sm whitespace-pre-wrap"
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className={cn(deskRail, "space-y-4")}>
        <DeskPageHeader surface="glass" title={copy.title} />

        <section role="log" aria-label={copy.title} aria-live="polite" className="flex flex-col gap-3">
          <p className={cn(glassSurface, bubble, "self-start rounded-bl-md text-[color:var(--text)]")}>{available ? copy.intro : copy.problems.unavailable}</p>
          {items.map((item) =>
            "card" in item ? (
              <div key={item.id} className="flex w-full max-w-[95%] flex-col gap-1 self-start">
                {item.label ? <p className="px-2 text-xs text-[color:var(--text-muted)] tabular-nums">{item.label}</p> : null}
                <PhoneCallCard
                  start={item.card}
                  titled={false}
                  onReport={(caseId, report) => {
                    open.current = report.offers.length ? { caseId, report } : null
                  }}
                  className="rounded-bl-md"
                />
              </div>
            ) : (
              <p key={item.id} className={cn(bubble, item.from === "user" ? "self-end rounded-br-md bg-[var(--accent)] text-white" : cn(glassSurface, "self-start rounded-bl-md text-[color:var(--text)]"))}>
                {item.text}
              </p>
            ),
          )}
          <div ref={end} />
        </section>

        <form
          className="sticky bottom-3 flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void send()
              }
            }}
            aria-label={copy.task}
            placeholder={copy.task}
            maxLength={600}
            rows={2}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 py-2 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[color:var(--text)] focus-visible:outline-none"
          />
          <PillButton type="submit" variant="accent" icon={SendHorizontal} disabled={busy || !draft.trim()} className="shrink-0 px-4" aria-label={t.chat.send}>
            <span className="max-sm:sr-only">{t.chat.send}</span>
          </PillButton>
        </form>
      </div>
    </div>
  )
}
