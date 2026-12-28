"use client"

import { useState } from "react"
import Link from "next/link"
import { Upload } from "lucide-react"

import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { UploadEntry } from "@/components/upload/upload-entry"
import { DocumentScanner } from "@/components/scanner/document-scanner"
import type { ScanPage } from "@/lib/scanner/session"
import { scannerCopy } from "@/lib/horizon/vollmacht/scanner-copy"
import { scanPagesToPdf } from "@/lib/letters/scan-to-pdf"
import { daysUntil, parseIsoDate } from "@/lib/letters/explanation"
import { clearPendingLetter, savePendingLetter } from "@/lib/letters/pending-letter"
import type { PublicLetterPreview } from "@/lib/letters/public-letter-preview"

const LOW_CONFIDENCE = 0.6

const button =
  "inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-base font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-foreground focus-visible:outline-none"

/**
 * The public letter upload: photograph or upload and see who wrote and the deadline. The full
 * explanation and the reply come after registration, from the file kept in this browser.
 */
export function PublicLetterUpload() {
  const { locale, t } = useLanguage()
  const copy = t.letterPublic
  const explainer = t.letterExplainer
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState("")
  const [preview, setPreview] = useState<PublicLetterPreview | null>(null)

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
      const payload = (await response.json().catch(() => ({}))) as { code?: string; preview?: PublicLetterPreview }
      if (!response.ok || !payload.preview) {
        setMessage(errorText(payload.code))
        return
      }
      setPreview(payload.preview)
      // Without browser storage the preview still shows; the letter is then uploaded again after registering.
      await savePendingLetter({ savedAt: Date.now(), file }).catch(() => undefined)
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
        copy={{ ...scannerCopy[locale], cameraTitle: t.uploadEntry.camera }}
        persist={false}
        onComplete={(pages) => void sendScan(pages)}
        onClose={() => setScanning(false)}
      />
    )
  }

  if (preview) {
    const deadline = parseIsoDate(preview.deadline)
    const days = deadline ? daysUntil(deadline, new Date()) : null
    const dateText = deadline
      ? new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${deadline}T00:00:00Z`))
      : null
    const left = days === null ? "" : days < 0 ? explainer.deadline.overdue.replace("{days}", String(-days)) : days === 0 ? explainer.deadline.today : explainer.deadline.daysLeft.replace("{days}", String(days))
    return (
      <article className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <header className="space-y-2">
          {preview.senderName ? (
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">{explainer.senderTypes[preview.senderType]}</p>
          ) : null}
          <h1 className="text-2xl font-semibold tracking-tight">{preview.senderName || explainer.senderTypes[preview.senderType]}</h1>
          <p className="text-base font-semibold tabular-nums">
            {dateText ? `${explainer.deadline.label.replace("{date}", dateText)} · ${left}` : preview.deadlineUnclear ? explainer.deadline.unclear : explainer.deadline.none}
          </p>
        </header>
        {preview.unreadPages.length > 0 ? (
          <p className="rounded-lg border border-border p-3 text-sm">{explainer.unreadPages.replace("{pages}", preview.unreadPages.join(", "))}</p>
        ) : null}
        {preview.confidence < LOW_CONFIDENCE ? <p className="rounded-lg border border-border p-3 text-sm">{explainer.lowConfidence}</p> : null}
        <p className="text-xs text-muted-foreground">{explainer.disclaimer}</p>
        <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
          <Link href={localizedPath("/auth/sign-up", locale)} className={cn(button, "bg-foreground text-background hover:bg-foreground/90")}>
            {copy.more}
          </Link>
          <button
            type="button"
            onClick={() => {
              setPreview(null)
              void clearPendingLetter().catch(() => undefined)
            }}
            className={cn(button, "border border-border bg-card hover:bg-muted")}
          >
            {copy.another}
          </button>
        </div>
        <p className="text-center text-xs text-muted-foreground">{copy.moreHint}</p>
      </article>
    )
  }

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t.uploadEntry.label}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.lead}</p>
      </div>
      <UploadEntry
        disabled={busy}
        onFile={(file) => void upload(file)}
        onScan={() => {
          setMessage("")
          setScanning(true)
        }}
        className={cn(button, "bg-foreground text-background hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-60")}
      >
        <Upload className="size-5" aria-hidden="true" />
        <span aria-live="polite">{busy ? copy.reading : t.uploadEntry.label}</span>
      </UploadEntry>
      {message ? <p role="alert" className="text-sm font-medium">{message}</p> : null}
    </section>
  )
}
