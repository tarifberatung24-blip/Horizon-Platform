"use client"

import { useEffect, useState } from "react"
import { PenLine } from "lucide-react"
import { CaseVollmachtCard } from "@/components/vollmacht/case-vollmacht-card"
import { PillButton } from "@/components/ui/desk"
import type { ChatVollmacht } from "@/lib/horizon/vollmacht/request"
import { loadChatVollmachten, requestChatVollmacht } from "@/lib/horizon/vollmacht/request-actions"
import { useLanguage } from "@/lib/i18n/language-context"

const field =
  "min-h-11 w-full rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"

/** The Vollmacht inside the chat, without a phone call: name the office, then read, sign, send or revoke. */
export function VollmachtStart() {
  const { locale, t } = useLanguage()
  const copy = t.caseVollmacht
  const [asked, setAsked] = useState<ChatVollmacht[]>([])
  const [institution, setInstitution] = useState("")
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    void loadChatVollmachten()
      .then((found) => {
        if (active) setAsked((now) => [...now, ...found.filter((one) => !now.some((other) => other.caseId === one.caseId))])
      })
      .catch(() => null)
    return () => {
      active = false
    }
  }, [])

  async function prepare() {
    setBusy(true)
    const made = await requestChatVollmacht({ institution, email: email.trim(), locale }).catch(() => null)
    setFailed(!made)
    if (made) {
      setAsked((now) => [made, ...now.filter((other) => other.caseId !== made.caseId)])
      setInstitution("")
      setEmail("")
    }
    setBusy(false)
  }

  return (
    <div className="space-y-4">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!busy) void prepare()
        }}
      >
        <label className="block space-y-1">
          <span className="text-xs text-[color:var(--text-muted)]">{copy.office}</span>
          <input required minLength={2} maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} className={field} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[color:var(--text-muted)]">{copy.officeMail}</span>
          <input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className={field} />
        </label>
        {failed ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.notPrepared}</p> : null}
        <PillButton type="submit" variant="accent" icon={PenLine} disabled={busy || institution.trim().length < 2} className="w-full sm:w-auto">{copy.prepare}</PillButton>
      </form>
      {asked.map((one) => (
        <section key={one.caseId} className="space-y-1">
          <h3 className="text-sm font-semibold break-words text-[color:var(--text)]">{one.institution}</h3>
          <CaseVollmachtCard caseId={one.caseId} callId={one.requestId} />
        </section>
      ))}
    </div>
  )
}
