"use client"

import { useEffect, useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { LetterSendForm } from "@/components/letters/letter-send-form"
import { CaseVollmachtCard } from "@/components/vollmacht/case-vollmacht-card"
import { GlassCard, PillButton } from "@/components/ui/desk"
import { explainOfficeReply } from "@/lib/horizon/inbound/actions"
import { acceptTimeText, answerSubject, followUpText, germanDay, type OfficeReply, type ReplyReading } from "@/lib/horizon/inbound/message"
import { useLanguage } from "@/lib/i18n/language-context"
import { markReplySeen } from "@/lib/notifications/unread-replies"
import { finishLetter } from "@/lib/letters/letter-details"

const heading = "text-sm font-semibold text-[color:var(--text)]"
const text = "text-sm whitespace-pre-wrap text-[color:var(--text)]"
const more = "flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-[color:var(--text-muted)]"

type Common = { gmailConnected: boolean; signerName: string | null }

/** One office answer in the chat: what it says, the times to choose from and the next e-mail. */
export function OfficeReplyCard({ caseId, messageId, reply, reading: stored, sent, gmailConnected, signerName }: Common & { caseId: string; messageId: string; reply: OfficeReply; reading: ReplyReading | null; sent?: boolean }) {
  const { locale, t } = useLanguage()
  const copy = t.officeReply
  const [reading, setReading] = useState(stored)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<{ date: string; time: string } | null>(null)

  useEffect(() => markReplySeen(messageId), [messageId])

  useEffect(() => {
    if (stored) return
    let active = true
    void explainOfficeReply({ caseId, messageId, locale })
      .catch(() => null)
      .then((result) => {
        if (!active) return
        if (result) setReading(result)
        else setFailed(true)
      })
    return () => {
      active = false
    }
  }, [caseId, messageId, locale, stored])

  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" })
  const when = ({ date, time }: { date: string; time: string }) => `${weekday.format(new Date(`${date}T00:00:00Z`))}, ${time}`
  const draft = chosen ? acceptTimeText(chosen) : reading && !reading.offers.length ? reading.replyDe : ""

  return (
    <GlassCard hover={false} className="w-full max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <h3 className={heading}>{copy.title.replace("{name}", reply.name || reply.email)}</h3>
      {!reading ? <p role="status" className={text}>{failed ? copy.failed : copy.reading}</p> : null}
      {reading ? (
        <>
          <p className={text}>{reading.summary}</p>
          {reading.deadline ? <p className={heading}>{copy.deadline} {germanDay(reading.deadline)}</p> : null}
          {reading.appointment ? <p className={heading}>{copy.appointment} {when(reading.appointment)} {reading.appointment.place}</p> : null}
          {reading.todo.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-[color:var(--text)]">{reading.todo.map((step) => <li key={step}>{step}</li>)}</ul> : null}
        </>
      ) : null}
      {reply.attachments.length ? <p className="text-xs break-words text-[color:var(--text-muted)]">{copy.attachments} {reply.attachments.join(", ")}</p> : null}
      <details className="group" open={failed}>
        <summary className={more}>{copy.original}<ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" /></summary>
        <p lang="de" className={`${text} break-words`}>{reply.text}</p>
      </details>
      {reading?.offers.length && !sent ? (
        <div className="space-y-2">
          <p className={heading}>{copy.offers}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {reading.offers.map((offer) => (
              <PillButton key={`${offer.date}${offer.time}`} variant={chosen?.date === offer.date && chosen.time === offer.time ? "accent" : "glass"} onClick={() => setChosen({ date: offer.date, time: offer.time })} className="w-full sm:w-auto">
                {[when(offer), offer.place].filter(Boolean).join(" · ")}
              </PillButton>
            ))}
          </div>
        </div>
      ) : null}
      {reading?.vollmachtRequired ? <CaseVollmachtCard caseId={caseId} callId={messageId} /> : null}
      {sent ? <p className={`${heading} flex items-center gap-2 break-words`}><Check className="size-4 shrink-0" aria-hidden="true" />{t.outgoingLetter.sent} · {reply.email}</p> : null}
      {draft && !sent ? (
        <LetterSendForm
          key={chosen ? `${chosen.date}${chosen.time}` : "reply"}
          german={finishLetter(draft, signerName)}
          subject={answerSubject(reply.subject)}
          recipient={reply.email}
          meaning={chosen ? copy.accepts.replace("{time}", `${germanDay(chosen.date)}, ${chosen.time}`) : reading?.replyMeaning}
          gmailConnected={gmailConnected}
          source={{ caseId, id: messageId }}
        />
      ) : null}
    </GlassCard>
  )
}

/** No answer for a week: a ready e-mail that asks again. The person sends it, or not. */
export function FollowUpCard({ caseId, sourceId, to, sentOn, gmailConnected, signerName }: Common & { caseId: string; sourceId: string; to: string; sentOn: string }) {
  const copy = useLanguage().t.officeReply
  return (
    <GlassCard hover={false} className="w-full max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <h3 className={heading}>{copy.silent.replace("{to}", to).replace("{date}", germanDay(sentOn))}</h3>
      <LetterSendForm
        german={finishLetter(followUpText(sentOn), signerName)}
        subject={`Nachfrage zu meiner E-Mail vom ${germanDay(sentOn)}`}
        recipient={to}
        meaning={copy.silentMeaning}
        gmailConnected={gmailConnected}
        source={{ caseId, id: sourceId }}
      />
    </GlassCard>
  )
}
