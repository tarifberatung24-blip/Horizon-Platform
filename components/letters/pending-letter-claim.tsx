"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { PUBLIC_LETTER_CLAIM_TTL_MS, PUBLIC_LETTER_STORAGE_KEY } from "@/lib/letters/public-letter-storage"

/**
 * Mounted for signed-in users. If the visitor explained a letter before registering, it is
 * saved as one of their letters once (so reminders and the letter page work) and opened.
 * Renders nothing; the pending copy is removed whatever the outcome, so it never repeats.
 */
export function PendingLetterClaim() {
  const router = useRouter()
  const { locale } = useLanguage()

  useEffect(() => {
    let pending: { savedAt?: unknown; result?: unknown } | null = null
    try {
      const raw = window.localStorage.getItem(PUBLIC_LETTER_STORAGE_KEY)
      if (!raw) return
      window.localStorage.removeItem(PUBLIC_LETTER_STORAGE_KEY)
      pending = JSON.parse(raw)
    } catch {
      return
    }
    if (!pending || typeof pending.savedAt !== "number" || Date.now() - pending.savedAt > PUBLIC_LETTER_CLAIM_TTL_MS) return
    void (async () => {
      try {
        const response = await fetch("/api/public/letter/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result: pending?.result }),
        })
        const payload = (await response.json().catch(() => ({}))) as { documentId?: string }
        if (response.ok && payload.documentId) router.push(`${localizedPath("/dashboard", locale)}?view=brief&doc=${payload.documentId}`)
      } catch {
        // The letter can be uploaded again from the inbox.
      }
    })()
  }, [router, locale])

  return null
}
