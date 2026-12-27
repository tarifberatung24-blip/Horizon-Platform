"use client"

import { withHorizonSignature } from "@/lib/letters/mail-signature"
import { useRef, useState } from "react"
import { Camera, Check, Download, FileText, Languages, Send, Upload, X } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { GlassCard, PillButton } from "@/components/ui/desk"
import { GoogleConnectButton } from "@/components/brand/google-connect-button"
import { DocumentScanner } from "@/components/scanner/document-scanner"
import { cameraSupport } from "@/lib/scanner/camera"
import { scannerCopy } from "@/lib/horizon/vollmacht/scanner-copy"
import { scanPagesToPdf } from "@/lib/letters/scan-to-pdf"
import { defaultSubject, remainingPlaceholders } from "@/lib/letters/outgoing-mail"
import { OwnMailButtons } from "@/components/letters/own-mail-buttons"
import { unwrapFilledGaps } from "@/lib/letters/letter-details"
import { requestLetter, type Recipient } from "@/app/[locale]/email-generator/generate-letter-client"

const ACCEPT = "application/pdf,image/jpeg,image/png"
const RECIPIENT_TYPES: Recipient[] = ["Finanzamt", "Jobcenter", "Familienkasse", "Health Insurance", "Other"]
const field =
  "min-h-12 w-full rounded-xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 text-base text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"

type Draft = { german: string; bulgarian: string }
type Phase = "edit" | "translating" | "review" | "sending" | "sent"

/**
 * One flow for an outgoing letter: scan or attach the document, type the address
 * and the text in Bulgarian, read the German version, confirm once and send it
 * from the user's own Gmail. Without a connected Gmail the finished letter opens in
 * the person's own mail app instead, which needs no Google approval. Reuses the live scanner, the letter generator
 * (`/api/generate-letter`), the Horizon document upload and the per-user Gmail.
 */
export function OutgoingLetter({ gmailConnected, gmailAvailable, senderName = "" }: { gmailConnected: boolean; gmailAvailable: boolean; senderName?: string }) {
  const { locale, t } = useLanguage()
  const copy = t.outgoingLetter
  const scanCopy = { ...scannerCopy[locale], cameraTitle: copy.scan }
  const fileInput = useRef<HTMLInputElement>(null)

  const [phase, setPhase] = useState<Phase>("edit")
  const [scanning, setScanning] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [to, setTo] = useState("")
  const [name, setName] = useState(senderName)
  const [recipientType, setRecipientType] = useState<Recipient>("Other")
  const [description, setDescription] = useState("")
  const [draft, setDraft] = useState<Draft | null>(null)
  const [german, setGerman] = useState("")
  const [gaps, setGaps] = useState<string[]>([])
  const [subject, setSubject] = useState("")
  const [saveHorizon, setSaveHorizon] = useState(true)
  const [saveDevice, setSaveDevice] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsGmail, setNeedsGmail] = useState(false)
  const viaGmail = gmailConnected && !needsGmail
  const showConnect = gmailAvailable && !viaGmail
  const [handedOver, setHandedOver] = useState(false)
  const [filed, setFiled] = useState<File | null>(null)
  const connectHref = `/api/integrations/google/connect?returnTo=${encodeURIComponent(localizedPath("/email-generator", locale))}`
  const [notes, setNotes] = useState<string[]>([])

  const errorText = (code?: string) => (code && code in copy.errors ? copy.errors[code as keyof typeof copy.errors] : copy.errors.generic)
  const openGaps = gaps.filter((gap) => german.includes(gap))
  const emailOk = /^[^\s@,;:"'<>()[\]]+@[^\s@,;:"'<>()[\]]+\.[A-Za-z]{2,}$/.test(to.trim())
  const canTranslate = phase === "edit" && emailOk && name.trim().length > 0 && description.trim().length > 0
  const canSend = phase === "review" && german.trim().length > 0 && openGaps.length === 0 && subject.trim().length > 0 && emailOk

  async function onScanned(pages: Parameters<typeof scanPagesToPdf>[0]) {
    setScanning(false)
    if (pages.length === 0) return
    try {
      setFile(await scanPagesToPdf(pages, `scan-${new Date().toISOString().slice(0, 10)}.pdf`))
      setError(null)
    } catch {
      setError(copy.errors.generic)
    }
  }

  async function translate() {
    setError(null)
    setHandedOver(false)
    setPhase("translating")
    const result = await requestLetter({ description, recipient: recipientType, locale, senderName: name.trim() })
    if ("error" in result) {
      setError(errorText(result.code))
      setPhase("edit")
      return
    }
    setDraft({ german: result.german, bulgarian: result.bulgarian })
    setGerman(withHorizonSignature(result.german))
    setGaps(remainingPlaceholders(result.german))
    setSubject(result.subject || defaultSubject(recipientType))
    setPhase("review")
  }

  function fillGap(gap: string, value: string) {
    const text = value.trim()
    if (text) setGerman((current) => current.split(gap).join(text))
  }

  async function send() {
    setError(null)
    setNeedsGmail(false)
    setPhase("sending")
    const form = new FormData()
    form.set("to", to.trim())
    form.set("subject", subject)
    form.set("body", unwrapFilledGaps(german, openGaps))
    form.set("confirmRecipient", "true")
    form.set("confirmContent", "true")
    if (file) form.set("file", file)
    let ok = false
    try {
      const response = await fetch("/api/letters/send", { method: "POST", body: form })
      const payload = (await response.json().catch(() => ({}))) as { code?: string }
      ok = response.ok
      if (!ok) {
        // A lost connection is no dead end: the form switches to the person's own mail app.
        if (payload.code === "CUSTOMER_GMAIL_UNAVAILABLE") setNeedsGmail(true)
        else setError(errorText(payload.code))
      }
    } catch {
      setError(copy.errors.generic)
    }
    if (!ok) {
      setPhase("review")
      return
    }

    // The mail is out. Saving is a separate, non-fatal step so a storage problem never reads as "not sent".
    const after: string[] = []
    if (file && saveHorizon) after.push(await saveToHorizon(file))
    if (file && saveDevice) downloadFile(file)
    setNotes(after)
    setPhase("sent")
  }

  async function saveToHorizon(document: File): Promise<string> {
    const upload = new FormData()
    upload.set("file", document)
    const saved = await fetch("/api/documents/upload", { method: "POST", body: upload }).then((r) => r.ok).catch(() => false)
    return saved ? copy.savedHorizon : copy.saveFailed
  }

  /** The letter was handed to the person's own mail app: keep the document once, as after a Gmail send. */
  function openedInOwnMail() {
    setHandedOver(true)
    if (!file || !saveHorizon || filed === file) return
    setFiled(file)
    void saveToHorizon(file).then((note) => setNotes([note]))
  }

  function reset() {
    setPhase("edit")
    setFile(null)
    setTo("")
    setDescription("")
    setDraft(null)
    setGerman("")
    setError(null)
    setNotes([])
    setHandedOver(false)
    setFiled(null)
  }

  if (scanning) {
    return <DocumentScanner copy={scanCopy} persist={false} onComplete={(pages) => void onScanned(pages)} onClose={() => setScanning(false)} />
  }

  if (phase === "sent") {
    return (
      <GlassCard hover={false} className="mx-auto w-full max-w-2xl space-y-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold text-[color:var(--text)]">
          <Check className="size-5 text-[color:var(--accent)]" aria-hidden="true" />
          {copy.sent}
        </p>
        {notes.map((note) => (
          <p key={note} className="text-sm text-[color:var(--text-muted)]">{note}</p>
        ))}
        <PillButton variant="glass" onClick={reset}>{copy.another}</PillButton>
      </GlassCard>
    )
  }

  const locked = phase === "translating" || phase === "sending"

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <GlassCard hover={false} className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--text)]!">{copy.title}</h1>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[color:var(--text)]">{copy.documentTitle}</p>
          {file ? (
            <div className="flex min-h-11 items-center gap-2 rounded-xl bg-[var(--field)] px-3 text-sm text-[color:var(--text)]">
              <FileText className="size-4 shrink-0 text-[color:var(--accent)]" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button
                type="button"
                aria-label={copy.remove}
                disabled={locked}
                onClick={() => setFile(null)}
                className="grid size-11 place-items-center rounded-full hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <PillButton
                variant="accent"
                icon={Camera}
                className="min-h-14 text-base"
                disabled={locked}
                onClick={() => {
                  // The live scanner where the browser has a camera API; otherwise the phone's own camera.
                  if (cameraSupport() === null) {
                    setScanning(true)
                  } else if (fileInput.current) {
                    fileInput.current.setAttribute("capture", "environment")
                    fileInput.current.accept = "image/jpeg,image/png"
                    fileInput.current.click()
                  }
                }}
              >
                {copy.scan}
              </PillButton>
              <PillButton
                variant="glass"
                icon={Upload}
                className="min-h-14 text-base"
                disabled={locked}
                onClick={() => {
                  if (!fileInput.current) return
                  fileInput.current.removeAttribute("capture")
                  fileInput.current.accept = ACCEPT
                  fileInput.current.click()
                }}
              >
                {copy.attach}
              </PillButton>
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const picked = event.target.files?.[0]
              event.target.value = ""
              if (!picked) return
              if (picked.type.startsWith("image/")) {
                void scanPagesToPdfFromImage(picked).then(setFile).catch(() => setFile(picked))
              } else {
                setFile(picked)
              }
            }}
          />
        </div>

        <label className="block space-y-1">
          <span className="text-sm font-semibold text-[color:var(--text)]">{copy.nameLabel}</span>
          <input
            autoComplete="name"
            value={name}
            disabled={locked}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ivan Petrov"
            className={field}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-semibold text-[color:var(--text)]">{copy.toLabel}</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={to}
            disabled={locked}
            onChange={(event) => setTo(event.target.value)}
            placeholder={copy.toPlaceholder}
            className={field}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-semibold text-[color:var(--text)]">{copy.recipientType}</span>
          <select value={recipientType} disabled={locked} onChange={(event) => setRecipientType(event.target.value as Recipient)} className={field}>
            {RECIPIENT_TYPES.map((type) => (
              <option key={type} value={type}>{copy.types[type]}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-semibold text-[color:var(--text)]">{copy.textLabel}</span>
          <textarea
            value={description}
            disabled={locked}
            onChange={(event) => setDescription(event.target.value)}
            rows={5}
            placeholder={copy.textPlaceholder}
            className={`${field} py-3 leading-6`}
          />
        </label>

        {phase === "edit" || phase === "translating" ? (
          <PillButton variant="accent" icon={Languages} disabled={!canTranslate} onClick={() => void translate()} className="min-h-14 w-full text-base">
            {phase === "translating" ? copy.translating : draft ? copy.translateAgain : copy.translate}
          </PillButton>
        ) : (
          <PillButton variant="glass" icon={Languages} disabled={locked} onClick={() => setPhase("edit")} className="min-h-12 w-full">
            {copy.editText}
          </PillButton>
        )}
        {error && phase !== "review" && phase !== "sending" ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      </GlassCard>

      {(phase === "review" || phase === "sending") && draft ? (
        <GlassCard hover={false} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-sm font-semibold text-[color:var(--text)]">{copy.germanLabel}</span>
            <textarea
              value={german}
              disabled={locked}
              onChange={(event) => setGerman(event.target.value)}
              onBlur={() => setGerman((current) => unwrapFilledGaps(current, gaps))}
              rows={12}
              lang="de"
              className={`${field} py-3 leading-6`}
            />
          </label>
          {openGaps.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[color:var(--text)]">{copy.placeholders}</p>
              {openGaps.map((gap) => (
                <label key={gap} className="block space-y-1">
                  <span lang="de" className="text-sm text-[color:var(--text)]">{gap.slice(1, -1)}</span>
                  <input
                    disabled={locked}
                    onBlur={(event) => fillGap(gap, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur()
                    }}
                    className={field}
                  />
                </label>
              ))}
            </div>
          ) : null}
          <details className="rounded-xl bg-[var(--field)] px-3 py-2 text-sm text-[color:var(--text)]">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{copy.bulgarianLabel}</summary>
            <p className="whitespace-pre-wrap pb-2 leading-6">{draft.bulgarian}</p>
          </details>
          <label className="block space-y-1">
            <span className="text-sm font-semibold text-[color:var(--text)]">{copy.subjectLabel}</span>
            <input value={subject} disabled={locked} onChange={(event) => setSubject(event.target.value)} maxLength={200} lang="de" className={field} />
          </label>

          {file ? (
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-3 text-sm text-[color:var(--text)]">
                <input type="checkbox" checked={saveHorizon} disabled={locked} onChange={(event) => setSaveHorizon(event.target.checked)} className="size-5 accent-[var(--accent)]" />
                {copy.saveHorizon}
              </label>
              {viaGmail ? (
                <label className="flex min-h-11 items-center gap-3 text-sm text-[color:var(--text)]">
                  <input type="checkbox" checked={saveDevice} disabled={locked} onChange={(event) => setSaveDevice(event.target.checked)} className="size-5 accent-[var(--accent)]" />
                  {copy.saveDevice}
                </label>
              ) : (
                <>
                  <p className="text-sm text-[color:var(--text)]">{t.ownMail.attachHint}</p>
                  <PillButton variant="glass" icon={Download} onClick={() => downloadFile(file)} className="w-full">{t.ownMail.attachFile}</PillButton>
                </>
              )}
            </div>
          ) : null}

          <div className="rounded-xl bg-[var(--field)] px-3 py-2 text-sm text-[color:var(--text)]">
            <p>{copy.summaryTo}: <span className="font-semibold">{to.trim()}</span></p>
            {file ? <p>{copy.summaryFile}: <span className="font-semibold">{file.name}</span></p> : null}
          </div>

          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          {viaGmail ? (
            <div className="sticky bottom-3 z-10 pt-1">
              <PillButton variant="accent" icon={Send} disabled={!canSend} onClick={() => void send()} className="min-h-14 w-full text-base">
                {phase === "sending" ? copy.sending : copy.send}
              </PillButton>
            </div>
          ) : (
            <>
              <OwnMailButtons key={draft.german} to={to} subject={subject} body={unwrapFilledGaps(german, openGaps)} disabled={!canSend} onOpen={openedInOwnMail} />
              {notes.map((note) => (
                <p key={note} className="text-sm text-[color:var(--text-muted)]">{note}</p>
              ))}
              {handedOver ? <PillButton variant="glass" onClick={reset} className="w-full">{copy.another}</PillButton> : null}
              {showConnect ? <GoogleConnectButton href={connectHref} label={copy.connectGmail} className="w-full" /> : null}
            </>
          )}
        </GlassCard>
      ) : null}
    </div>
  )
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** A photo from the phone's camera becomes a one-page PDF, like a scan. */
async function scanPagesToPdfFromImage(image: File): Promise<File> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error("read_failed"))
    reader.readAsDataURL(image)
  })
  const name = image.name.replace(/\.[^.]+$/, "") || "scan"
  return scanPagesToPdf([{ id: crypto.randomUUID(), dataUrl, rotation: 0 } as Parameters<typeof scanPagesToPdf>[0][number]], `${name}.pdf`)
}
