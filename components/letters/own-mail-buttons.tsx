"use client"

import { useState, useSyncExternalStore } from "react"
import { Check, Copy, Mail } from "lucide-react"

import { GoogleMark } from "@/components/brand/google-connect-button"
import { PillButton, pillClassName } from "@/components/ui/desk"
import { useLanguage } from "@/lib/i18n/language-context"
import { buildGmailComposeHref, buildOwnMailHref } from "@/lib/letters/reply-draft"

const subscribe = () => () => {}

/**
 * Sends a finished letter from the person's own mail app, without any connected
 * account: recipient, subject and text are filled in, the person presses "send"
 * there. The text is copied too, for mail apps that ignore or shorten a prefilled
 * one. Gmail is offered on every device: a browser without a mail app does nothing on
 * the first button and cannot tell us so. HORIZON cannot see whether it was sent, so nothing here says "sent".
 */
export function OwnMailButtons({ to, subject, body, disabled = false, onOpen }: { to: string; subject: string; body: string; disabled?: boolean; onOpen?: () => void }) {
  const { t } = useLanguage()
  const copy = t.ownMail
  const [opened, setOpened] = useState(false)
  // The copied text, not a flag: an edit afterwards must not read as "copied".
  const [copiedBody, setCopiedBody] = useState<string | null>(null)
  const copied = copiedBody === body
  const phone = useSyncExternalStore(subscribe, () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), () => false)

  async function copyText() {
    try {
      await navigator.clipboard.writeText(body)
      setCopiedBody(body)
    } catch {
      setCopiedBody(null)
    }
  }

  function open() {
    void copyText()
    setOpened(true)
    onOpen?.()
  }

  const main = "min-h-14 w-full text-base"
  return (
    <div className="space-y-2">
      {disabled ? (
        <PillButton variant="accent" icon={Mail} disabled className={main}>{copy.open}</PillButton>
      ) : (
        <a href={buildOwnMailHref({ to, subject, body }, phone)} onClick={open} className={pillClassName("accent", main)}>
          <Mail className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{copy.open}</span>
        </a>
      )}
      <div className="flex flex-wrap gap-2">
        {disabled ? (
          <PillButton variant="glass" disabled className="flex-1">
            <GoogleMark className="size-4" />
            <span className="truncate">{copy.gmail}</span>
          </PillButton>
        ) : (
          <a href={buildGmailComposeHref({ to, subject, body })} target="_blank" rel="noopener noreferrer" onClick={open} className={pillClassName("glass", "flex-1")}>
            <GoogleMark className="size-4" />
            <span className="truncate">{copy.gmail}</span>
          </a>
        )}
        <PillButton variant="glass" icon={copied ? Check : Copy} disabled={disabled} onClick={() => void copyText()} className="flex-1">
          {copied ? copy.copied : copy.copy}
        </PillButton>
      </div>
      {opened ? (
        <p role="status" className="text-sm text-[color:var(--text)]">
          {copy.opened}{copied ? ` ${copy.pasteHint}` : ""}
        </p>
      ) : null}
    </div>
  )
}
