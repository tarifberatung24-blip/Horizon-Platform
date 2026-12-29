"use client"

import { useState } from "react"
import { Phone } from "lucide-react"
import { PhoneCallCard, type PhoneCard } from "@/components/phone/phone-call-card"
import { PillButton } from "@/components/ui/desk"
import { preparePhoneCall } from "@/lib/horizon/phone/actions"
import type { PendingCall, PhoneReportView } from "@/lib/horizon/phone/job"
import { useLanguage } from "@/lib/i18n/language-context"

/** The phone consultant on a case: calls under way, finished reports, and a new call. */
export function CasePhonePanel({ caseId, ...loaded }: { caseId: string; pending: readonly PendingCall[]; reports: readonly PhoneReportView[] }) {
  const copy = useLanguage().t.phoneCall
  // A server action can refresh the page while a card already follows its call: the lists stay as they were opened.
  const [{ pending, reports }] = useState(loaded)
  const [card, setCard] = useState<PhoneCard | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function open() {
    setBusy(true)
    const preview = await preparePhoneCall({ task: "", caseId }).catch(() => null)
    setFailed(!preview)
    if (preview) setCard({ step: "ask", task: "", preview })
    setBusy(false)
  }

  return (
    <section id="case-phone" className="space-y-3">
      {reports.map((report) => <PhoneCallCard key={report.callId} start={{ step: "done", caseId, report }} />)}
      {pending.map((call) => <PhoneCallCard key={call.callId} start={{ step: "calling", caseId, call }} />)}
      {card ? <PhoneCallCard start={card} /> : <PillButton variant="glass" icon={Phone} disabled={busy} onClick={() => void open()}>{copy.title}</PillButton>}
      {failed ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.problems.unavailable}</p> : null}
    </section>
  )
}
