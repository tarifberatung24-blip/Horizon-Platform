"use client"

import { useCallback, useEffect, useState } from "react"
import { Mail, PenLine } from "lucide-react"
import { SignaturePad } from "@/components/vollmacht/signature-pad"
import { PillButton } from "@/components/ui/desk"
import { loadCaseVollmacht, saveProfileAddress } from "@/lib/horizon/vollmacht/actions"
import type { CaseVollmacht, ProfileAddress } from "@/lib/horizon/vollmacht/case-draft"
import { useLanguage } from "@/lib/i18n/language-context"
import { cn } from "@/lib/utils"

const field =
  "min-h-11 w-full rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
const muted = "text-xs text-[color:var(--text-muted)]"
const PROFILE_FIELDS = ["firstName", "lastName", "street", "postalCode", "city"] as const

/** Shown under a call's report when the office asked for a Vollmacht. Signing sends nothing. */
export function CaseVollmachtCard({ caseId, callId }: { caseId: string; callId: string }) {
  const { locale, t } = useLanguage()
  const copy = t.caseVollmacht
  const [state, setState] = useState<CaseVollmacht | null>(null)

  const load = useCallback(async () => {
    setState(await loadCaseVollmacht({ caseId, callId, locale }).catch(() => ({ state: "unavailable" as const })))
  }, [caseId, callId, locale])
  useEffect(() => {
    void load()
  }, [load])

  if (!state || state.state === "none") return null
  return (
    <section className="space-y-3 border-t border-[color:var(--glass-border)] pt-3">
      <h4 className="text-sm font-semibold text-[color:var(--text)]">{copy.title}</h4>
      {state.state === "unavailable" ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.unavailable}</p> : null}
      {state.state === "missing" ? <Missing state={state} onSaved={load} /> : null}
      {state.state === "ready" ? <Document key={`${state.documentId}:${state.status}`} state={state} onSigned={load} /> : null}
    </section>
  )
}

function Missing({ state, onSaved }: { state: Extract<CaseVollmacht, { state: "missing" }>; onSaved: () => Promise<void> }) {
  const copy = useLanguage().t.caseVollmacht
  const [values, setValues] = useState<ProfileAddress>(state.profile)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const typeable = PROFILE_FIELDS.some((name) => state.missing.includes(name))

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        const saved = await saveProfileAddress(values).catch(() => ({ ok: false }))
        setFailed(!saved.ok)
        if (saved.ok) await onSaved()
        setBusy(false)
      }}
    >
      <p className="text-sm text-[color:var(--text)]">{copy.missing} {state.missing.map((name) => copy.fields[name]).join(", ")}.</p>
      {typeable ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {PROFILE_FIELDS.map((name) => (
              <label key={name} className="block space-y-1">
                <span className={muted}>{copy.fields[name]}</span>
                <input required value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })} inputMode={name === "postalCode" ? "numeric" : undefined} pattern={name === "postalCode" ? "\\d{5}" : undefined} className={field} />
              </label>
            ))}
          </div>
          {failed ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.notSaved}</p> : null}
          <PillButton type="submit" variant="accent" disabled={busy} className="w-full sm:w-auto">{copy.save}</PillButton>
        </>
      ) : null}
    </form>
  )
}

type Loaded = { legalText: string | null; draftSha256: string | null; downloadUrl: string; reference: string; sendStatus: string }

function Document({ state, onSigned }: { state: Extract<CaseVollmacht, { state: "ready" }>; onSigned: () => Promise<void> }) {
  const { locale, t } = useLanguage()
  const copy = t.caseVollmacht
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [name, setName] = useState("")
  const [signature, setSignature] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const draft = state.status === "draft"

  useEffect(() => {
    let active = true
    void (async () => {
      const response = await fetch(`/api/vollmacht/documents/${state.documentId}`).catch(() => null)
      const body = response?.ok ? await response.json().catch(() => null) : null
      if (!active) return
      if (body) setLoaded({ legalText: body.document.legalText, draftSha256: body.document.draftSha256, downloadUrl: body.downloadUrl, reference: body.document.documentReference, sendStatus: body.document.sendStatus })
      setFailed(!body)
    })()
    return () => {
      active = false
    }
  }, [state.documentId, state.status])

  async function sign() {
    setBusy(true)
    setProblem(null)
    const response = await fetch(`/api/vollmacht/documents/${state.documentId}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale, reviewedSha256: loaded?.draftSha256, signatureName: name, signaturePng: signature, consentConfirmed: true, signatureConfirmed: true }),
    }).catch(() => null)
    if (response?.ok) await onSigned()
    else {
      const body = await response?.json().catch(() => null)
      setProblem(body?.code === "SIGNATURE_NAME_MISMATCH" ? copy.nameMismatch.replace("{name}", state.signatureName) : copy.signFailed)
    }
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-[color:var(--text)]">{loaded?.sendStatus === "sent" && state.status === "signed" ? copy.sent : copy.status[state.status]}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[color:var(--text)]">
        {copy.explain.map((line) => <li key={line}>{line}</li>)}
      </ul>
      {state.request.reason ? <p className={muted}>{copy.reason} {state.request.reason}</p> : null}
      {state.request.email ? <p className={cn(muted, "break-all")}>{copy.officeEmail} {state.request.email}</p> : null}
      {failed ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.unavailable}</p> : null}
      {loaded ? (
        <a href={loaded.downloadUrl} className="inline-flex min-h-11 items-center text-sm font-semibold text-[color:var(--text)] underline">{copy.download}</a>
      ) : null}
      {state.status === "signed" && loaded ? <Send state={state} loaded={loaded} onSent={() => setLoaded({ ...loaded, sendStatus: "sent" })} /> : null}
      {state.status === "signed" ? <Revoke documentId={state.documentId} onRevoked={onSigned} /> : null}
      {draft && loaded?.legalText ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy) void sign()
          }}
        >
          <p lang="de" className="max-h-72 overflow-y-auto rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] p-3 text-sm whitespace-pre-wrap text-[color:var(--text)]">{loaded.legalText}</p>
          <p className={muted}>{copy.warning}</p>
          <label className="flex min-h-11 items-start gap-2 text-sm text-[color:var(--text)]">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 size-4" />
            <span>{copy.consent}</span>
          </label>
          <label className="block space-y-1">
            <span className={muted}>{copy.typeName} {state.signatureName}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={201} className={field} />
          </label>
          <SignaturePad label={copy.draw} clearLabel={copy.clear} onChange={setSignature} />
          {problem ? <p role="alert" className="text-sm text-[color:var(--text)]">{problem}</p> : null}
          <PillButton type="submit" variant="accent" icon={PenLine} disabled={busy || !agreed || !signature || name.trim().length < 3} className="w-full sm:w-auto">{copy.sign}</PillButton>
        </form>
      ) : null}
    </div>
  )
}

/** The person sees address and text, and their press sends the signed PDF from their own Gmail. */
function Send({ state, loaded, onSent }: { state: Extract<CaseVollmacht, { state: "ready" }>; loaded: Loaded; onSent: () => void }) {
  const { locale, t } = useLanguage()
  const copy = t.caseVollmacht
  const [to, setTo] = useState(state.request.email)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  if (loaded.sendStatus === "sent") return null
  // The letter to the office is German whatever language the app speaks.
  const subject = `Vollmacht ${loaded.reference} – ${state.signatureName}`
  const body = `Sehr geehrte Damen und Herren,\n\nim Anhang erhalten Sie meine unterschriebene Vollmacht (${loaded.reference}).\n\nMit freundlichen Grüßen\n${state.signatureName}`

  async function send() {
    setBusy(true)
    setProblem(null)
    const response = await fetch(`/api/vollmacht/documents/${state.documentId}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale, recipientEmail: to.trim(), subject, body, recipientConfirmed: true, sendConfirmed: true }),
    }).catch(() => null)
    const answer = await response?.json().catch(() => null)
    if (answer?.status === "sent") onSent()
    else setProblem(answer?.code === "CUSTOMER_GMAIL_UNAVAILABLE" ? copy.noGmail : answer?.status === "result_pending" ? copy.sendUnclear : copy.sendFailed)
    setBusy(false)
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void send()
      }}
    >
      <label className="block space-y-1">
        <span className={muted}>{copy.officeEmail}</span>
        <input type="email" required value={to} onChange={(event) => setTo(event.target.value)} maxLength={254} className={field} />
      </label>
      <p lang="de" className="rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] p-3 text-sm break-words whitespace-pre-wrap text-[color:var(--text)]">{`${subject}\n\n${body}`}</p>
      {problem ? (
        <p role="alert" className="text-sm text-[color:var(--text)]">
          {problem}{" "}
          {problem === copy.noGmail ? <a href={`/${locale}/konto/integrationen`} className="underline">{copy.connect}</a> : null}
        </p>
      ) : null}
      <PillButton type="submit" variant="accent" icon={Mail} disabled={busy || !to.includes("@")} className="w-full sm:w-auto">{copy.send}</PillButton>
    </form>
  )
}

function Revoke({ documentId, onRevoked }: { documentId: string; onRevoked: () => Promise<void> }) {
  const copy = useLanguage().t.caseVollmacht
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function revoke() {
    setBusy(true)
    const response = await fetch(`/api/vollmacht/documents/${documentId}/revoke`, { method: "POST" }).catch(() => null)
    setFailed(!response?.ok)
    if (response?.ok) await onRevoked()
    setBusy(false)
  }

  return (
    <div className="space-y-2">
      {asked ? <p className={muted}>{copy.revokeWarning}</p> : null}
      {failed ? <p role="alert" className="text-sm text-[color:var(--text)]">{copy.revokeFailed}</p> : null}
      <PillButton variant="glass" disabled={busy} onClick={() => (asked ? void revoke() : setAsked(true))} className="w-full sm:w-auto">{asked ? copy.revokeYes : copy.revoke}</PillButton>
    </div>
  )
}
