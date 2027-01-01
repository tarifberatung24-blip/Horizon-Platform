"use client"

import { useLanguage } from "@/lib/i18n/language-context"
import { officeFinderUrl } from "@/lib/letters/office-finder"

/** Under an empty recipient: the official page where the responsible office is found. Null for other senders. */
export function RecipientFinder({ senderType, text }: { senderType?: string | null; text: string }) {
  const copy = useLanguage().t.letterExplainer.reply
  const url = officeFinderUrl(senderType, text)
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold underline">
      {copy.recipientFind}
    </a>
  )
}
