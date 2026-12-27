"use client"

import { LetterSendForm } from "@/components/letters/letter-send-form"
import { useLanguage } from "@/lib/i18n/language-context"
import type { LetterExplanation } from "@/lib/letters/explanation"
import { replyDraftBody, replyDraftSubject } from "@/lib/letters/reply-draft"

export type ReplyDraftSendProps = {
  explanation: Pick<LetterExplanation, "senderName" | "subject" | "replyDraftDe" | "replyMeaning">
  suggestedRecipient?: string | null
  gmailConnected?: boolean
  /** The person's name from the profile; signs the reply. */
  signerName?: string | null
}

/** The German reply to an explained letter, signed and ready to send with one press. */
export function ReplyDraftSend({ explanation, suggestedRecipient = null, gmailConnected = false, signerName = null }: ReplyDraftSendProps) {
  const copy = useLanguage().t.letterExplainer.reply
  const draft = explanation.replyDraftDe ?? ""
  if (!draft.trim()) return null
  return (
    <LetterSendForm
      german={replyDraftBody(draft, signerName)}
      subject={replyDraftSubject({ ...explanation, body: draft })}
      recipient={suggestedRecipient}
      meaning={explanation.replyMeaning}
      recipientNote={suggestedRecipient ? copy.recipientHint : copy.recipientMissing}
      gmailConnected={gmailConnected}
    />
  )
}
