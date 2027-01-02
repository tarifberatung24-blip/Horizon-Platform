"use client"

import { useEffect, useId, useState, type ReactNode } from "react"
import { Check, Copy, Mail, Send } from "lucide-react"

import { PillButton } from "@/components/ui/desk"
import { OwnMailButtons } from "@/components/letters/own-mail-buttons"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { unwrapFilledGaps } from "@/lib/letters/letter-details"
import { clearMailDraft, gmailConnectHref, readMailDraft, saveMailDraft } from "@/lib/letters/mail-draft"
import { withHorizonSignature } from "@/lib/letters/mail-signature"
import { doubtList, openDoubts, type LetterCheck } from "@/lib/letters/redhead"
import { OUTGOING_MAX_BODY, OUTGOING_MAX_SUBJECT, remainingPlaceholders } from "@/lib/letters/outgoing-mail"

export type LetterSendFormProps = {
  /** The German e-mail text, already signed. */
  german: string
  subject: string
  recipient?: string | null
  /** What the German text says, in the reader's language. */
  meaning?: string | null
  /** Shown under the recipient, e.g. where the suggestion comes from. */
  recipientNote?: ReactNode
  gmailConnected?: boolean
  /** The stored message or document this text belongs to; its conversation remembers that it was sent. */
  source?: { caseId: string | null; id: string } | null
  /** It was sent earlier in this conversation. */
  sent?: boolean
  /** RedHead's verdict on this text: a doubted value left in it is asked about before it is sent. */
  check?: LetterCheck
}

const FIELD = "w-full rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
const SECONDARY = "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-xs font-semibold text-[color:var(--text)] hover:bg-[var(--chip-hover)]"
const LABEL = "block text-xs font-medium text-[color:var(--text)]"
const ADDRESS = /^[^\s@,;:"'<>()[\]]+@[^\s@,;:"'<>()[\]]+\.[A-Za-z]{2,}$/

/**
 * A finished German e-mail: recipient, subject and text on screen, all editable, and one
 * button that sends exactly what is shown from the person's own connected Gmail
 * (`/api/letters/send`). That press is the confirmation of both recipient and text. Without
 * a connected Gmail the e-mail opens in the person's own mail app instead.
 */
export function LetterSendForm({ german, subject: initialSubject, recipient = null, meaning = null, recipientNote = null, gmailConnected = false, source = null, sent = false, check }: LetterSendFormProps) {
  const { locale, t } = useLanguage()
  const copy = t.letterExplainer.reply
  const send = t.outgoingLetter
  const id = useId()
  const [body, setBody] = useState(() => withHorizonSignature(german))
  const [gaps] = useState(() => remainingPlaceholders(german))
  const [values, setValues] = useState<Record<string, string>>({})
  const [subject, setSubject] = useState(initialSubject)
  const [to, setTo] = useState(recipient ?? "")
  const [phase, setPhase] = useState<"edit" | "sending" | "sent">(sent ? "sent" : "edit")
  const [error, setError] = useState<string | null>(null)
  const [gmailLost, setGmailLost] = useState(false)
  const [copied, setCopied] = useState(false)

  // Kept with the draft: after a reload the message has no verdict of its own any more.
  const [verdict, setVerdict] = useState(check)
  /** What the person confirmed as right; a new doubted value asks again. */
  const [confirmed, setConfirmed] = useState("")
  const [asking, setAsking] = useState(false)

  // What was typed stays in this browser until the e-mail is out: connecting Gmail leaves the page.
  const draftId = source?.id ?? null
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    // After hydration only: the server does not know what this browser kept.
    const timer = window.setTimeout(() => {
      const draft = draftId && !sent ? readMailDraft(draftId) : null
      if (draft) {
        setTo(draft.to)
        setSubject(draft.subject)
        setBody(draft.body)
        setValues(draft.values)
        setVerdict((current) => current ?? draft.check)
      }
      setRestored(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [draftId, sent])
  useEffect(() => {
    if (!draftId || !restored) return
    if (phase === "sent") clearMailDraft(draftId)
    else saveMailDraft(draftId, { to, subject, body, values, check: verdict })
  }, [draftId, restored, phase, to, subject, body, values, verdict])
  // Google sends the person back to this same conversation, not to the settings page.
  const connectHref = source?.caseId ? gmailConnectHref(locale, source.caseId) : localizedPath("/konto/integrationen/email", locale)

  const viaGmail = gmailConnected && !gmailLost
  /** Where the answer goes is said before the press. */
  const [replyInChat, setReplyInChat] = useState(false)
  const [replyCaseId, setReplyCaseId] = useState<string | null>(null)
  useEffect(() => {
    if (!viaGmail || sent) return
    let active = true
    void (async () => {
      const answer = await fetch("/api/letters/send").then((response) => response.json()).catch(() => null)
      if (active && answer?.replyInChat === true) setReplyInChat(true)
    })()
    return () => {
      active = false
    }
  }, [viaGmail, sent])
  const openGaps = gaps.filter((gap) => body.includes(gap))
  /** The text as it leaves: typed gap values filled in, brackets the person typed into dropped. */
  const text = unwrapFilledGaps(
    openGaps.reduce((current, gap) => (values[gap]?.trim() ? current.split(gap).join(values[gap].trim()) : current), body),
    openGaps.filter((gap) => !values[gap]?.trim()),
  )
  const ready =
    text.trim().length > 0 && text.length <= OUTGOING_MAX_BODY && subject.trim().length > 0 && remainingPlaceholders(text).length === 0
  const addressOk = ADDRESS.test(to.trim())
  const locked = phase !== "edit"
  const doubts = openDoubts(verdict, `${subject}\n${text}`)
  const question = doubts.length ? doubtList(doubts, locale) : ""
  const unconfirmed = Boolean(question) && confirmed !== question

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function submit(anyway = false) {
    if (phase !== "edit") return
    if (unconfirmed && !anyway) {
      setAsking(true)
      return
    }
    setAsking(false)
    setError(null)
    setPhase("sending")
    const form = new FormData()
    form.set("to", to.trim())
    form.set("subject", subject)
    form.set("body", text)
    form.set("confirmRecipient", "true")
    form.set("confirmContent", "true")
    if (source?.caseId) {
      form.set("caseId", source.caseId)
      form.set("sourceId", source.id)
    }
    try {
      const response = await fetch("/api/letters/send", { method: "POST", body: form })
      const payload = (await response.json().catch(() => null)) as { status?: string; code?: string; replyCaseId?: string } | null
      if (response.ok && payload?.status === "sent") {
        setBody(text)
        setPhase("sent")
        setReplyCaseId(payload.replyCaseId ?? null)
        return
      }
      // A lost connection is no dead end: the form switches to the person's own mail app.
      if (payload?.code === "CUSTOMER_GMAIL_UNAVAILABLE") setGmailLost(true)
      const code = payload?.code ?? ""
      setError(code in send.errors ? send.errors[code as keyof typeof send.errors] : send.errors.generic)
    } catch {
      setError(send.errors.generic)
    }
    setPhase("edit")
  }

  return (
    <div className="space-y-3 rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] p-3">
      {meaning ? (
        <div>
          <p className="text-xs font-medium text-[color:var(--text)]">{copy.meaning}</p>
          <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[color:var(--text)]">{meaning}</p>
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor={`${id}-to`} className={LABEL}>{copy.recipientLabel}</label>
        <input
          id={`${id}-to`}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={to}
          readOnly={locked}
          onChange={(event) => {
            setTo(event.target.value)
            setError(null)
          }}
          placeholder={copy.recipientPlaceholder}
          className={`${FIELD} min-h-11`}
        />
        {recipientNote ? <p className="text-xs text-[color:var(--text-muted)]">{recipientNote}</p> : null}
      </div>

      <div className="space-y-1">
        <label htmlFor={`${id}-subject`} className={LABEL}>{send.subjectLabel}</label>
        <input
          id={`${id}-subject`}
          type="text"
          lang="de"
          maxLength={OUTGOING_MAX_SUBJECT}
          value={subject}
          readOnly={locked}
          onChange={(event) => setSubject(event.target.value)}
          className={`${FIELD} min-h-11`}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${id}-body`} className={LABEL}>{copy.textLabel}</label>
        <textarea
          id={`${id}-body`}
          lang="de"
          rows={10}
          maxLength={OUTGOING_MAX_BODY}
          value={body}
          readOnly={locked}
          onChange={(event) => {
            setBody(event.target.value)
            setCopied(false)
          }}
          className={`${FIELD} resize-y py-2 leading-6`}
        />
        {viaGmail ? (
          <button type="button" onClick={() => void copyText()} className={SECONDARY}>
            {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? copy.copied : copy.copy}
          </button>
        ) : null}
      </div>

      {openGaps.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[color:var(--text)]">{copy.fillIn}</p>
          {openGaps.map((gap) => (
            <label key={gap} className="block space-y-1 text-xs text-[color:var(--text)]">
              <span lang="de">{gap.slice(1, -1)}</span>
              <input
                type="text"
                value={values[gap] ?? ""}
                readOnly={locked}
                onChange={(event) => setValues((current) => ({ ...current, [gap]: event.target.value }))}
                className={`${FIELD} min-h-11`}
              />
            </label>
          ))}
        </div>
      ) : null}

      {viaGmail && asking && unconfirmed && phase === "edit" ? (
        <div role="alert" className="space-y-2 rounded-lg border border-[color:var(--glass-border)] p-3">
          <p className="text-sm break-words text-[color:var(--text)]">⛑️ {send.doubt.replace("{list}", question)}</p>
          <div className="flex flex-wrap gap-2">
            <PillButton variant="accent" onClick={() => { setAsking(false); document.getElementById(`${id}-body`)?.focus() }}>{send.doubtFix}</PillButton>
            <button type="button" disabled={!ready || !addressOk} onClick={() => { setConfirmed(question); void submit(true) }} className={SECONDARY}>{send.doubtSend}</button>
          </div>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}

      {replyInChat ? <p className="text-xs text-[color:var(--text-muted)]">{t.officeReply.note}</p> : null}
      {replyCaseId && source?.caseId !== replyCaseId ? (
        <a href={localizedPath(`/dashboard?case=${replyCaseId}`, locale)} className={SECONDARY}>{t.officeReply.openChat}</a>
      ) : null}

      {phase === "sent" ? (
        <p role="status" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[color:var(--text)]">
          <Check className="size-4" aria-hidden="true" />
          {send.sent}
        </p>
      ) : viaGmail && asking && unconfirmed ? null : viaGmail ? (
        <PillButton variant="accent" icon={Send} disabled={!ready || !addressOk || locked} onClick={() => void submit()} className="min-h-14 w-full text-base">
          {phase === "sending" ? send.sending : send.send}
        </PillButton>
      ) : (
        <div className="space-y-2">
          {unconfirmed ? (
            <div role="alert" className="space-y-2 rounded-lg border border-[color:var(--glass-border)] p-3">
              <p className="text-sm break-words text-[color:var(--text)]">⛑️ {send.doubt.replace("{list}", question)}</p>
              <button type="button" onClick={() => setConfirmed(question)} className={SECONDARY}>{send.doubtConfirm}</button>
            </div>
          ) : null}
          <OwnMailButtons to={to} subject={subject} body={text} disabled={!ready || unconfirmed} />
          <a href={connectHref} className={SECONDARY}>
            <Mail className="size-3.5" aria-hidden="true" />
            {copy.connectGmail}
          </a>
        </div>
      )}
    </div>
  )
}
