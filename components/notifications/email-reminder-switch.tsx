"use client"

import { useEffect, useState } from "react"
import { Mail, MailCheck } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n/language-context"
import { inboxCopy } from "@/lib/notifications/copy"
import { announceEmailReminders, onEmailReminders } from "@/lib/notifications/email-preference"

/**
 * Shown next to a deadline: e-mail reminders are off until the user presses this.
 * One setting for the whole account, the same as in the mailbox.
 */
export function EmailReminderSwitch({ buttonClassName }: { buttonClassName?: string } = {}) {
  const { locale } = useLanguage()
  const copy = inboxCopy[locale]
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" })
        if (!response.ok) return
        const data = (await response.json()) as { emailEnabled?: boolean }
        if (active) setEnabled(data.emailEnabled === true)
      } catch {
        // Without the current setting there is nothing safe to show.
      }
    })()
    const stop = onEmailReminders(setEnabled)
    return () => {
      active = false
      stop()
    }
  }, [])

  async function toggle() {
    setBusy(true)
    setFailed(false)
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "email", enabled: !enabled }),
      })
      if (!response.ok) throw new Error("preference")
      announceEmailReminders(!enabled)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (enabled === null) return null

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="email-reminder-switch">
      {enabled ? (
        <>
          <p className="flex items-center gap-1.5 text-xs">
            <MailCheck className="size-4 shrink-0" aria-hidden="true" />
            {copy.reminderActive}
          </p>
          <Button type="button" size="sm" variant="ghost" className={cn("min-h-11", buttonClassName)} disabled={busy} onClick={() => void toggle()}>
            {copy.reminderStop}
          </Button>
        </>
      ) : (
        <Button type="button" size="sm" variant="outline" className={cn("min-h-11", buttonClassName)} disabled={busy} onClick={() => void toggle()}>
          <Mail className="mr-2 size-4" aria-hidden="true" />
          {copy.reminderOffer}
        </Button>
      )}
      {failed ? <p role="alert" className="text-xs">{copy.reminderFailed}</p> : null}
    </div>
  )
}
