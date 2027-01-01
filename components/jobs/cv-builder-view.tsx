"use client"

import { useEffect, useState } from "react"
import { Check, Copy, Download, Plus, Printer, Trash2 } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { cvFreeTextHasCyrillic, cvToText, emptyCv, emptyJob, isCvReady, LANGUAGE_LEVELS, type CvData, type CvJob } from "@/lib/jobs/cv"
import { profileFromCv } from "@/lib/jobs/profile"
import { DeskPageHeader, GlassCard, PillButton, deskRail } from "@/components/ui/desk"
import { cn } from "@/lib/utils"

const inputClass =
  "min-h-11 w-full rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
const labelClass = "space-y-1.5 text-sm font-semibold text-[color:var(--text)]"
const STEPS = ["contact", "goal", "jobs", "schools", "languages", "finish"] as const

/**
 * CV builder: one short question screen at a time, like the tax questionnaire. The
 * answers stay in this component (nothing is stored). The CV is made from a German
 * template; if the person agrees, the EU-hosted AI improves the wording first.
 */
export function CvBuilderView({ embedded = false }: { embedded?: boolean }) {
  const { t } = useLanguage()
  const copy = t.cv
  const [cv, setCv] = useState<CvData>(() => ({ ...emptyCv(), jobs: [emptyJob()], schools: [{ school: "", degree: "", year: "" }], languages: [{ language: "", level: "A2" }] }))
  const [step, setStep] = useState(0)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [leftover, setLeftover] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // "unknown" until the profile API answered; "unavailable" hides the option (table not created yet).
  const [profileState, setProfileState] = useState<"unknown" | "unavailable" | "none" | "saved">("unknown")
  const [profileConsent, setProfileConsent] = useState(false)
  const [profileMessage, setProfileMessage] = useState("")

  useEffect(() => {
    let active = true
    fetch("/api/horizon/jobs/profile")
      .then(async (response) => {
        if (!active) return
        if (!response.ok) return setProfileState("unavailable")
        const data = (await response.json().catch(() => null)) as { profile?: unknown } | null
        setProfileState(data?.profile ? "saved" : "none")
      })
      .catch(() => active && setProfileState("unavailable"))
    return () => {
      active = false
    }
  }, [])

  const patch = (next: Partial<CvData>) => setCv((prev) => ({ ...prev, ...next }))
  const setJob = (i: number, next: Partial<CvJob>) => patch({ jobs: cv.jobs.map((j, n) => (n === i ? { ...j, ...next } : j)) })
  const ready = isCvReady(cv)
  const current = STEPS[step]

  async function make(withAi: boolean) {
    setNotice("")
    setLeftover(false)
    if (!withAi) {
      setLeftover(cvFreeTextHasCyrillic(cv))
      return setResult(cvToText(cv))
    }
    setBusy(true)
    try {
      const response = await fetch("/api/horizon/jobs/cv", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv, consent: true }) })
      const data = (await response.json().catch(() => null)) as { cv?: CvData; code?: string } | null
      if (response.ok && data?.cv) {
        setLeftover(cvFreeTextHasCyrillic(data.cv))
        return setResult(cvToText(data.cv))
      }
      setNotice(data?.code === "AUTHENTICATION_REQUIRED" ? copy.mustSignIn : copy.aiFailed)
      setLeftover(cvFreeTextHasCyrillic(cv))
      setResult(cvToText(cv))
    } catch {
      setNotice(copy.aiFailed)
      setLeftover(cvFreeTextHasCyrillic(cv))
      setResult(cvToText(cv))
    } finally {
      setBusy(false)
    }
  }

  async function saveProfile() {
    const profile = profileFromCv(cv)
    setProfileMessage("")
    if (!profile) return setProfileMessage(copy.profileNeed)
    try {
      const response = await fetch("/api/horizon/jobs/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, consent: true }) })
      if (!response.ok) return setProfileMessage(copy.profileFailed)
      setProfileState("saved")
      setProfileMessage(copy.profileSaved)
    } catch {
      setProfileMessage(copy.profileFailed)
    }
  }

  async function removeProfile() {
    setProfileMessage("")
    try {
      const response = await fetch("/api/horizon/jobs/profile", { method: "DELETE" })
      if (!response.ok) return setProfileMessage(copy.profileFailed)
      setProfileState("none")
      setProfileConsent(false)
      setProfileMessage(copy.profileRemoved)
    } catch {
      setProfileMessage(copy.profileFailed)
    }
  }

  async function downloadPdf() {
    if (!result) return
    try {
      const response = await fetch("/api/documents/text-to-pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: result }) })
      if (!response.ok) throw new Error("PDF_FAILED")
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = "lebenslauf.pdf"
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setNotice(copy.pdfFailed)
    }
  }

  async function copyText() {
    if (!result) return
    await navigator.clipboard?.writeText(result)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const nav = (
    <div className="flex flex-wrap gap-2 print:hidden">
      {step > 0 ? <PillButton variant="glass" onClick={() => setStep(step - 1)}>{copy.back}</PillButton> : null}
      {step < STEPS.length - 1 ? <PillButton variant="accent" onClick={() => setStep(step + 1)}>{copy.next}</PillButton> : null}
    </div>
  )

  return (
    <div className={embedded ? undefined : "px-4 py-6 sm:px-6 lg:px-8"}>
      <div className={cn(deskRail, "space-y-4")}>
        {embedded ? null : <DeskPageHeader surface="glass" eyebrow={t.agency.tabs.jobs} title={copy.title} description={copy.description} />}

        {result !== null ? (
          <GlassCard className="space-y-4">
            <h2 className="text-sm font-semibold text-[color:var(--text)] print:hidden">{copy.resultTitle}</h2>
            <p className="text-xs text-[color:var(--text-muted)] print:hidden">{copy.resultHint}</p>
            {notice ? <p role="status" className="text-sm text-[color:var(--text)] print:hidden">{notice}</p> : null}
            {leftover ? <p role="status" className="text-sm text-[color:var(--text)] print:hidden">{copy.leftoverBulgarian}</p> : null}
            <pre data-testid="cv-result" className="whitespace-pre-wrap break-words rounded-lg bg-[var(--chip)] p-4 font-sans text-sm text-[color:var(--text)] print:bg-transparent">{result}</pre>
            <div className="flex flex-wrap gap-2 print:hidden">
              <PillButton variant="accent" onClick={copyText}>{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? copy.copied : copy.copy}</PillButton>
              {embedded ? (
                // Printing the chat would print the whole conversation: a PDF of the CV alone instead.
                <PillButton variant="glass" onClick={downloadPdf}><Download className="size-4" aria-hidden />PDF</PillButton>
              ) : (
                <PillButton variant="glass" onClick={() => window.print()}><Printer className="size-4" aria-hidden />{copy.print}</PillButton>
              )}
              <PillButton variant="glass" onClick={() => setResult(null)}>{copy.edit}</PillButton>
            </div>
          </GlassCard>
        ) : null}
        {result !== null && (profileState === "none" || profileState === "saved") ? (
          <GlassCard className="space-y-3 print:hidden">
            <h2 className="text-sm font-semibold text-[color:var(--text)]">{copy.profileTitle}</h2>
            <p className="text-sm text-[color:var(--text-muted)]">{copy.profileText}</p>
            {profileState === "none" ? (
              <>
                <label className="flex items-start gap-3 text-sm text-[color:var(--text)]">
                  <input type="checkbox" className="mt-1 size-5" checked={profileConsent} onChange={(e) => setProfileConsent(e.target.checked)} />
                  <span>{copy.profileConsent}</span>
                </label>
                <PillButton variant="accent" disabled={!profileConsent} onClick={saveProfile}>{copy.profileSave}</PillButton>
              </>
            ) : (
              <PillButton variant="glass" icon={Trash2} onClick={removeProfile}>{copy.profileRemove}</PillButton>
            )}
            {profileMessage ? <p role="status" className="text-sm text-[color:var(--text)]">{profileMessage}</p> : null}
          </GlassCard>
        ) : null}
        {result === null ? (
          <GlassCard className="space-y-4">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[color:var(--text-muted)]">{copy.step.replace("{n}", String(step + 1)).replace("{total}", String(STEPS.length))}</p>

            {current === "contact" ? (
              <div className="space-y-3">
                <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.contactTitle}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}><span>{copy.name}</span><input className={inputClass} value={cv.name} maxLength={120} autoComplete="name" onChange={(e) => patch({ name: e.target.value })} /></label>
                  <label className={labelClass}><span>{copy.city}</span><input className={inputClass} value={cv.city} maxLength={120} autoComplete="address-level2" onChange={(e) => patch({ city: e.target.value })} /></label>
                  <label className={labelClass}><span>{copy.phone}</span><input className={inputClass} value={cv.phone} maxLength={120} inputMode="tel" autoComplete="tel" onChange={(e) => patch({ phone: e.target.value })} /></label>
                  <label className={labelClass}><span>{copy.email}</span><input className={inputClass} value={cv.email} maxLength={120} inputMode="email" autoComplete="email" onChange={(e) => patch({ email: e.target.value })} /></label>
                </div>
              </div>
            ) : null}

            {current === "goal" ? (
              <div className="space-y-3">
                <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.goalTitle}</h2>
                <label className={labelClass}><span>{copy.goal}</span><input className={inputClass} value={cv.goal} maxLength={120} placeholder={copy.goalPlaceholder} onChange={(e) => patch({ goal: e.target.value })} /></label>
              </div>
            ) : null}

            {current === "jobs" ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.jobsTitle}</h2>
                  <p className="text-xs text-[color:var(--text-muted)]">{copy.jobsHint}</p>
                </div>
                {cv.jobs.map((job, i) => (
                  <div key={i} className="grid gap-3 rounded-lg border border-[color:var(--glass-border)] p-3 sm:grid-cols-2">
                    <label className={labelClass}><span>{copy.role}</span><input className={inputClass} value={job.role} maxLength={120} onChange={(e) => setJob(i, { role: e.target.value })} /></label>
                    <label className={labelClass}><span>{copy.employer}</span><input className={inputClass} value={job.employer} maxLength={120} onChange={(e) => setJob(i, { employer: e.target.value })} /></label>
                    <label className={labelClass}><span>{copy.place}</span><input className={inputClass} value={job.place} maxLength={120} onChange={(e) => setJob(i, { place: e.target.value })} /></label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelClass}><span>{copy.from}</span><input className={inputClass} value={job.from} maxLength={10} inputMode="numeric" onChange={(e) => setJob(i, { from: e.target.value })} /></label>
                      <label className={labelClass}><span>{copy.to}</span><input className={inputClass} value={job.to} maxLength={10} inputMode="numeric" onChange={(e) => setJob(i, { to: e.target.value })} /></label>
                    </div>
                    <label className={cn(labelClass, "sm:col-span-2")}><span>{copy.tasks}</span><textarea className={cn(inputClass, "min-h-20 py-2")} value={job.tasks} maxLength={600} placeholder={copy.tasksPlaceholder} onChange={(e) => setJob(i, { tasks: e.target.value })} /></label>
                    {cv.jobs.length > 1 ? <PillButton variant="glass" onClick={() => patch({ jobs: cv.jobs.filter((_, n) => n !== i) })}><Trash2 className="size-4" aria-hidden />{copy.remove}</PillButton> : null}
                  </div>
                ))}
                {cv.jobs.length < 8 ? <PillButton variant="glass" onClick={() => patch({ jobs: [...cv.jobs, emptyJob()] })}><Plus className="size-4" aria-hidden />{copy.addJob}</PillButton> : null}
              </div>
            ) : null}

            {current === "schools" ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.schoolsTitle}</h2>
                {cv.schools.map((school, i) => (
                  <div key={i} className="grid gap-3 rounded-lg border border-[color:var(--glass-border)] p-3 sm:grid-cols-3">
                    <label className={labelClass}><span>{copy.school}</span><input className={inputClass} value={school.school} maxLength={120} onChange={(e) => patch({ schools: cv.schools.map((s, n) => (n === i ? { ...s, school: e.target.value } : s)) })} /></label>
                    <label className={labelClass}><span>{copy.degree}</span><input className={inputClass} value={school.degree} maxLength={120} onChange={(e) => patch({ schools: cv.schools.map((s, n) => (n === i ? { ...s, degree: e.target.value } : s)) })} /></label>
                    <label className={labelClass}><span>{copy.year}</span><input className={inputClass} value={school.year} maxLength={10} inputMode="numeric" onChange={(e) => patch({ schools: cv.schools.map((s, n) => (n === i ? { ...s, year: e.target.value } : s)) })} /></label>
                  </div>
                ))}
                {cv.schools.length < 5 ? <PillButton variant="glass" onClick={() => patch({ schools: [...cv.schools, { school: "", degree: "", year: "" }] })}><Plus className="size-4" aria-hidden />{copy.addSchool}</PillButton> : null}
              </div>
            ) : null}

            {current === "languages" ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.languagesTitle}</h2>
                {cv.languages.map((lang, i) => (
                  <div key={i} className="grid gap-3 sm:grid-cols-2">
                    <label className={labelClass}><span>{copy.language}</span><input className={inputClass} value={lang.language} maxLength={120} onChange={(e) => patch({ languages: cv.languages.map((l, n) => (n === i ? { ...l, language: e.target.value } : l)) })} /></label>
                    <label className={labelClass}><span>{copy.level}</span>
                      <select className={inputClass} value={lang.level} onChange={(e) => patch({ languages: cv.languages.map((l, n) => (n === i ? { ...l, level: e.target.value } : l)) })}>
                        {LANGUAGE_LEVELS.map((level) => <option key={level} value={level}>{level === "native" ? copy.native : level}</option>)}
                      </select>
                    </label>
                  </div>
                ))}
                {cv.languages.length < 6 ? <PillButton variant="glass" onClick={() => patch({ languages: [...cv.languages, { language: "", level: "A2" }] })}><Plus className="size-4" aria-hidden />{copy.addLanguage}</PillButton> : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}><span>{copy.licence}</span><input className={inputClass} value={cv.licence} maxLength={120} placeholder={copy.licencePlaceholder} onChange={(e) => patch({ licence: e.target.value })} /></label>
                  <label className={labelClass}><span>{copy.extra}</span><input className={inputClass} value={cv.extra} maxLength={600} placeholder={copy.extraPlaceholder} onChange={(e) => patch({ extra: e.target.value })} /></label>
                </div>
              </div>
            ) : null}

            {current === "finish" ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.finishTitle}</h2>
                {!ready ? <p role="status" className="text-sm text-[color:var(--text)]">{copy.needMore}</p> : null}
                <label className="flex items-start gap-3 text-sm text-[color:var(--text)]">
                  <input type="checkbox" className="mt-1 size-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  <span>{copy.consentLabel}</span>
                </label>
                <p className="text-xs text-[color:var(--text-muted)]">{copy.consentNote}</p>
                <div className="flex flex-wrap gap-2">
                  <PillButton variant="accent" disabled={!ready || !consent || busy} onClick={() => make(true)}>{busy ? copy.working : copy.makeAi}</PillButton>
                  <PillButton variant="glass" disabled={!ready || busy} onClick={() => make(false)}>{copy.makeTemplate}</PillButton>
                </div>
              </div>
            ) : null}

            {nav}
          </GlassCard>
        ) : null}
      </div>
    </div>
  )
}
