"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { DeskPageHeader, DeskSectionHeader, GlassCard, deskRail } from "@/components/ui/desk"
import { PhoneCallCard, PhoneReport } from "@/components/phone/phone-call-card"
import type { PhoneOverview, PhonePreview } from "@/lib/horizon/phone/service"
import { useLanguage } from "@/lib/i18n/language-context"
import { cn } from "@/lib/utils"

/** The phone consultant's own page: a new call, the calls under way, and every past conversation. */
export function CallsView({ preview, overview: loaded }: { preview: PhonePreview | null; overview: PhoneOverview }) {
  // A server action can refresh the page while a card already follows its call: the list stays as it was opened.
  const [overview] = useState(loaded)
  const [started, setStarted] = useState(0)
  const { locale, t } = useLanguage()
  const copy = t.phoneCall
  const day = new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { timeZone: "Europe/Berlin", dateStyle: "medium" })
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className={cn(deskRail, "space-y-4")}>
        <DeskPageHeader surface="glass" title={copy.title} description={copy.intro} />

        {overview.pending.map((call) => <PhoneCallCard key={call.callId} start={{ step: "calling", caseId: call.caseId, call }} />)}

        {preview ? (
          // Each started call keeps its card, and an empty one follows for the next.
          Array.from({ length: started + 1 }, (_, i) => <PhoneCallCard key={i} titled={false} start={{ step: "ask", task: "", preview }} onCaseId={() => setStarted((n) => n + 1)} />)
        ) : (
          <GlassCard hover={false} className="p-4"><p role="status" className="text-sm text-[color:var(--text)]">{copy.problems.unavailable}</p></GlassCard>
        )}

        {overview.reports.length > 0 ? (
          <GlassCard hover={false} className="p-0">
            <DeskSectionHeader surface="glass" title={copy.past} count={overview.reports.length} />
            <ul className="divide-y divide-[color:var(--glass-border)]">
              {overview.reports.map((report) => (
                <li key={report.callId}>
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-[color:var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]">
                      <span className="min-w-0 truncate">{report.callee}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-[color:var(--text-muted)] tabular-nums">
                        {day.format(new Date(report.createdAt))}
                        <ChevronDown className="size-4 transition-none group-open:rotate-180" aria-hidden="true" />
                      </span>
                    </summary>
                    <div className="space-y-3 px-4 pb-4">
                      <PhoneReport caseId={report.caseId} report={report} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </GlassCard>
        ) : null}
      </div>
    </div>
  )
}
