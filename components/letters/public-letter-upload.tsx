"use client"

import { useState } from "react"
import Link from "next/link"
import { Camera, Upload } from "lucide-react"

import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { DocumentScanner } from "@/components/scanner/document-scanner"
import { cameraSupport } from "@/lib/scanner/camera"
import type { ScanPage } from "@/lib/scanner/session"
import { scannerCopy } from "@/lib/horizon/vollmacht/scanner-copy"
import { scanPagesToPdf } from "@/lib/letters/scan-to-pdf"
import { daysUntil, parseIsoDate, type StoredLetterExplanation } from "@/lib/letters/explanation"
import { PUBLIC_LETTER_STORAGE_KEY } from "@/lib/letters/public-letter-storage"

const ACCEPT = "application/pdf,image/jpeg,image/png"
const CAMERA_ACCEPT = "image/jpeg,image/png"
const LOW_CONFIDENCE = 0.6

const button =
  "inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-base font-semibold transition-colors focus-within:ring-2 focus-within:ring-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"

/**
 * The public letter upload: photograph or upload, read the explanation, and only then register
 * (to keep it and get a reminder before the deadline). Nothing is saved on the server here.
 */
export function PublicLetterUpload() {
  const { locale, t } = useLanguage()
  const copy = t.letterPublic
  const explainer = t.letterExplainer
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState("")
  const [result, setResult] = useState<StoredLetterExplanation | null>(null)

  const errorText = (code?: string) => (code && code in copy.errors ? copy.errors[code as keyof typeof copy.errors] : copy.errors.generic)

  async function upload(file?: File) {
    if (!file) return
    setBusy(true)
    setMessage("")
    const form = new FormData()
    form.append("file", file)
    form.append("locale", locale)
    try {
      const response = await fetch("/api/public/letter", { method: "POST", body: form })
      const payload = (await response.json().catch(() => ({}))) as { code?: string; result?: StoredLetterExplanation }
      if (!response.ok || !payload.result) {
        setMessage(errorText(payload.code))
        return
      }
      setResult(payload.result)
      try {
        window.localStorage.setItem(PUBLIC_LETTER_STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), result: payload.result }))
      } catch {
        // The explanation is still shown; only the "keep it after registering" step is lost.
      }
    } catch {
      setMessage(copy.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  async function sendScan(pages: ScanPage[]) {
    setScanning(false)
    if (pages.length === 0) return
    try {
      await upload(await scanPagesToPdf(pages, `scan-${new Date().toISOString().slice(0, 10)}.pdf`))
    } catch {
      setMessage(copy.errors.generic)
    }
  }

  if (scanning) {
    return (
      <DocumentScanner
        copy={{ ...scannerCopy[locale], cameraTitle: copy.camera }}
        persist={false}
        onComplete={(pages) => void sendScan(pages)}
        onClose={() => setScanning(false)}
      />
    )
  }

  if (result) {
    const e = result.explanation
    const deadline = parseIsoDate(e.deadline)
    const days = deadline ? daysUntil(deadline, new Date()) : null
    const dateText = deadline
      ? new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${deadline}T00:00:00Z`))
      : null
    const left = days === null ? "" : days < 0 ? explainer.deadline.overdue.replace("{days}", String(-days)) : days === 0 ? explainer.deadline.today : explainer.deadline.daysLeft.replace("{days}", String(days))
    return (
      <article className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <header className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {explainer.senderTypes[e.senderType]}
            {e.senderName ? ` · ${e.senderName}` : ""}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{e.subject || copy.title}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full border border-foreground px-2.5 py-0.5 font-semibold">{explainer.urgency[e.urgency]}</span>
            <span className="tabular-nums text-muted-foreground">
              {dateText ? `${explainer.deadline.label.replace("{date}", dateText)} · ${left}` : explainer.deadline.none}
            </span>
          </p>
        </header>
        {(result.readingConfidence ?? 1) < LOW_CONFIDENCE || e.confidence < LOW_CONFIDENCE ? (
          <p className="rounded-lg border border-border p-3 text-sm">{explainer.lowConfidence}</p>
        ) : null}
        <section>
          <h2 className="text-sm font-semibold">{explainer.meaning}</h2>
          <p className="mt-1 whitespace-pre-line text-sm leading-6">{e.meaning}</p>
        </section>
        {e.nextSteps.length > 0 ? (
          <section>
            <h2 className="text-sm font-semibold">{explainer.steps}</h2>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm leading-6">
              {e.nextSteps.map((step, index) => <li key={index}>{step}</li>)}
            </ol>
          </section>
        ) : null}
        {e.consequences ? (
          <section>
            <h2 className="text-sm font-semibold">{explainer.consequences}</h2>
            <p className="mt-1 text-sm leading-6">{e.consequences}</p>
          </section>
        ) : null}
        <p className="text-xs text-muted-foreground">{explainer.disclaimer}</p>
        <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
          <Link href={localizedPath("/auth/sign-up", locale)} className={cn(button, "bg-foreground text-background hover:bg-foreground/90")}>
            {copy.remind}
          </Link>
          <button type="button" onClick={() => setResult(null)} className={cn(button, "border border-border bg-card hover:bg-muted")}>
            {copy.another}
          </button>
        </div>
        <p className="text-center text-xs text-muted-foreground">{copy.remindHint}</p>
      </article>
    )
  }

  const picker = (capture: boolean) => (
    <input
      className="sr-only"
      type="file"
      accept={capture ? CAMERA_ACCEPT : ACCEPT}
      {...(capture ? { capture: "environment" as const } : {})}
      disabled={busy}
      onChange={(event) => {
        void upload(event.target.files?.[0])
        event.target.value = ""
      }}
    />
  )

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{copy.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.lead}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label
          onClick={(event) => {
            if (busy || cameraSupport() !== null) return
            event.preventDefault()
            setMessage("")
            setScanning(true)
          }}
          className={cn(button, "bg-foreground text-background hover:bg-foreground/90")}
        >
          <Camera className="size-5" aria-hidden="true" />
          {busy ? copy.reading : copy.camera}
          {picker(true)}
        </label>
        <label className={cn(button, "border border-border bg-card hover:bg-muted")}>
          <Upload className="size-5" aria-hidden="true" />
          {copy.file}
          {picker(false)}
        </label>
      </div>
      {message ? <p role="alert" className="text-sm font-medium">{message}</p> : null}
    </section>
  )
}
