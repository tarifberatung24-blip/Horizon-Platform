"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { savePendingLetter, shouldKeepPendingLetter, takePendingLetter } from "@/lib/letters/pending-letter"

/**
 * Mounted for signed-in users. If the visitor uploaded a letter before registering, the file kept
 * in their browser is uploaded once as their own letter and opened, where the full explanation
 * and the reply are made. Renders nothing.
 */
export function PendingLetterClaim() {
  const router = useRouter()
  const { locale } = useLanguage()
  // A new account is sent through the first setup before it can open a letter: wait for its end.
  const inSetup = usePathname().includes("/onboarding")

  useEffect(() => {
    if (inSetup) return
    void (async () => {
      const pending = await takePendingLetter().catch(() => null)
      if (!pending) return
      const keep = () => savePendingLetter(pending).catch(() => undefined)
      try {
        const form = new FormData()
        form.append("file", pending.file)
        const response = await fetch("/api/documents/upload", { method: "POST", body: form })
        const payload = (await response.json().catch(() => ({}))) as { document?: { id: string } }
        if (response.ok && payload.document) router.push(`${localizedPath("/dashboard", locale)}?view=brief&doc=${payload.document.id}`)
        else if (shouldKeepPendingLetter(response.status)) await keep()
      } catch {
        await keep()
      }
    })()
  }, [router, locale, inSetup])

  return null
}
