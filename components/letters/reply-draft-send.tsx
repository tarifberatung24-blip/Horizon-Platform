"use client"

import { withHorizonSignature } from "@/lib/letters/mail-signature"
import { useId, useState, useTransition } from "react"
import dynamic from "next/dynamic"
import { Check, Copy, Mail, SendHorizontal } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { prepareLetterReplyDraft } from "@/lib/letters/reply-draft-actions"
import { buildMailtoHref, replyDraftSubject } from "@/lib/letters/reply-draft"
import { OUTGOING_MAX_BODY, remainingPlaceholders } from "@/lib/letters/outgoing-mail"
import type { LetterExplanation } from "@/lib/letters/explanation"

const SendPanel = dynamic(
  () => import("@/components/guide/send-panel").then((module) => module.SendPanel),
  { ssr: false },
)

export type ReplyDraftSendProps = {
  documentId: string
  explanation: Pick<LetterExplanation, "senderName" | "subject" | "replyDraftDe" | "replyMeaning">
  suggestedRecipient?: string | null
  gmailConnected?: boolean
  caseId?: string | null
}

const FIELD = "w-full rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
const SECONDARY = "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-xs font-semibold text-[color:var(--text)] hover:bg-[var(--chip-hover)]"

/**
 * The German reply: what it says in the reader's language, the editable text, one
 * field per open [placeholder], then the existing send pipeline. The text is saved
 * as an approved case draft and the existing SendPanel asks for the recipient
 * confirmation and the explicit send confirmation. The recipient is prefilled from
 * the letter when found, and stays editable; without Gmail the connect flow and a
 * prefilled mailto: fallback are shown alongside copying.
 */
export function ReplyDraftSend({
  documentId,
  explanation,
  suggestedRecipient = null,
  gmailConnected = false,
  caseId = null,
}: ReplyDraftSendProps) {
  const { locale, t } = useLanguage()
  const copy = t.letterExplainer.reply
  const id = useId()
  const original = explanation.replyDraftDe ?? ""
  const [body, setBody] = useState(() => withHorizonSignature(original))
  const [recipient, setRecipient] = useState(suggestedRecipient ?? "")
  const [prepared, setPrepared] = useState<{ caseId: string; draftId: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [pending, startTransition] = useTransition()

  if (!original.trim()) return null

  const subject = replyDraftSubject({ ...explanation, body })
  const placeholders = remainingPlaceholders(body)
  const ready = body.trim().length > 0 && body.length <= OUTGOING_MAX_BODY && placeholders.length === 0

  const errorText =
    error === "invalid_recipient"
      ? copy.invalidRecipient
      : error
        ? copy.prepareFailed
        : null

  /** Any change invalidates the prepared draft: the send step must never hold older text. */
  function changeBody(value: string) {
    setBody(value)
    setPrepared(null)
    setError(null)
    setCopied(false)
  }

  function fill(placeholder: string, value: string) {
    const text = value.trim()
    if (text) changeBody(body.split(placeholder).join(text))
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(body)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function prepare() {
    const value = recipient.trim()
    if (!value) {
      setError("invalid_recipient")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await prepareLetterReplyDraft({ documentId, caseId, recipient: value, body, locale })
      if (result.status === "ready") {
        setPrepared({ caseId: result.caseId, draftId: result.draftId })
      } else {
        setPrepared(null)
        setError(result.status)
      }
    })
  }

  return (
    <div className="space-y-3 rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] p-3">
      {explanation.replyMeaning ? (
        <div>
          <p className="text-xs font-medium text-[color:var(--text)]">{copy.meaning}</p>
          <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[color:var(--text)]">{explanation.replyMeaning}</p>
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor={`${id}-body`} className="block text-xs font-medium text-[color:var(--text)]">{copy.textLabel}</label>
        <textarea
          id={`${id}-body`}
          lang="de"
          rows={10}
          maxLength={OUTGOING_MAX_BODY}
          value={body}
          readOnly={pending}
          onChange={(event) => changeBody(event.target.value)}
          className={`${FIELD} resize-y py-2 leading-6`}
        />
        <button type="button" onClick={() => void copyText()} className={SECONDARY}>
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? copy.copied : copy.copy}
        </button>
      </div>

      {placeholders.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[color:var(--text)]">{copy.fillIn}</p>
          {placeholders.map((placeholder) => (
            <label key={placeholder} className="block space-y-1 text-xs text-[color:var(--text)]">
              <span lang="de">{placeholder.slice(1, -1)}</span>
              <input
                type="text"
                onBlur={(event) => fill(placeholder, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                className={`${FIELD} min-h-11`}
              />
            </label>
          ))}
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor={`${id}-to`} className="block text-xs font-medium text-[color:var(--text)]">
          {copy.recipientLabel}
        </label>
        <input
          id={`${id}-to`}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={recipient}
          readOnly={pending}
          onChange={(event) => {
            setRecipient(event.target.value)
            setPrepared(null)
            setError(null)
          }}
          placeholder={copy.recipientPlaceholder}
          className={`${FIELD} min-h-11`}
        />
        <p className="text-xs text-[color:var(--text-muted)]">{suggestedRecipient ? copy.recipientHint : copy.recipientMissing}</p>
      </div>

      {!gmailConnected ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <a href={localizedPath("/konto/integrationen/email", locale)} className={SECONDARY}>
              <Mail className="size-3.5" aria-hidden="true" />
              {copy.connectGmail}
            </a>
            {ready ? <a href={buildMailtoHref({ to: recipient, subject, body })} className={SECONDARY}>{copy.mailto}</a> : null}
          </div>
          <p className="text-xs text-[color:var(--text-muted)]">{copy.noGmail}</p>
        </div>
      ) : null}

      <button
        type="button"
        onClick={prepare}
        disabled={pending || !recipient.trim() || !ready}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        <SendHorizontal className="size-3.5" aria-hidden="true" />
        {pending ? copy.preparing : copy.prepare}
      </button>

      {errorText ? <p role="alert" className="text-xs text-red-700">{errorText}</p> : null}

      {prepared ? (
        <div className="rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] p-3">
          <SendPanel key={prepared.draftId} caseId={prepared.caseId} locale={locale} draftId={prepared.draftId} />
        </div>
      ) : null}
    </div>
  )
}
