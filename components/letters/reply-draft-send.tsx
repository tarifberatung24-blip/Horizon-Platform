"use client"

import { LetterSendForm, type LetterSendFormProps } from "@/components/letters/letter-send-form"
import { RecipientFinder } from "@/components/letters/recipient-finder"
import { useLanguage } from "@/lib/i18n/language-context"
import type { LetterExplanation } from "@/lib/letters/explanation"
import { fillKnownDates, replyDraftBody, replyDraftSubject } from "@/lib/letters/reply-draft"

export type ReplyDraftSendProps = {
  explanation: Pick<LetterExplanation, "senderName" | "subject" | "replyDraftDe" | "replyMeaning"> & Partial<Pick<LetterExplanation, "deadline" | "senderType" | "check">>
  suggestedRecipient?: string | null
  gmailConnected?: boolean
  /** The person's name from the profile; signs the reply. */
  signerName?: string | null
  source?: LetterSendFormProps["source"]
  sent?: boolean
}

/** The German reply to an explained letter, signed and ready to send with one press. */
export function ReplyDraftSend({ explanation, suggestedRecipient = null, gmailConnected = false, signerName = null, source = null, sent = false }: ReplyDraftSendProps) {
  const copy = useLanguage().t.letterExplainer.reply
  const draft = fillKnownDates(explanation.replyDraftDe ?? "", explanation.deadline)
  if (!draft.trim()) return null
  return (
    <LetterSendForm
      german={replyDraftBody(draft, signerName)}
      subject={replyDraftSubject({ ...explanation, body: draft })}
      recipient={suggestedRecipient}
      meaning={fillKnownDates(explanation.replyMeaning ?? "", explanation.deadline)}
      recipientNote={suggestedRecipient ? copy.recipientHint : <>{copy.recipientMissing}<RecipientFinder senderType={explanation.senderType} text={explanation.senderName} /></>}
      gmailConnected={gmailConnected}
      source={source}
      sent={sent}
      check={explanation.check}
    />
  )
}
