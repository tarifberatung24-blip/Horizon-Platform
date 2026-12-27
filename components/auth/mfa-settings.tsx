"use client"

import { FormEvent, useEffect, useState } from "react"
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { useLanguage } from "@/lib/i18n/language-context"
import { cn } from "@/lib/utils"

type Enrollment = { id: string; qrCode: string; secret: string }

/** Inset panel on the glass card: token colours only, so it follows the light and dark theme. */
const insetClass = "rounded-2xl border border-border bg-foreground/5 p-4 sm:p-5"
const actionDisabled = "disabled:pointer-events-none disabled:opacity-60"

export function MfaSettings() {
  const { locale } = useLanguage()
  const de = locale === "de"
  const copy = de
    ? {
        loadStateError: "Der Status der Zwei-Faktor-Authentifizierung konnte nicht geladen werden.",
        startError: "Die Einrichtung konnte nicht gestartet werden.",
        startErrorRetry: "Die Einrichtung konnte nicht gestartet werden. Bitte erneut versuchen.",
        invalidCode: "Bitte einen gültigen 6-stelligen Code eingeben.",
        verifyError: "Der Code ist falsch oder abgelaufen. Bitte den aktuellen Code aus der App eingeben.",
        enabled: "Die Zwei-Faktor-Authentifizierung wurde erfolgreich aktiviert.",
        disableConfirm: "Zwei-Faktor-Authentifizierung für dieses Konto deaktivieren?",
        disableError: "Die Schutzfunktion konnte nicht deaktiviert werden. Bitte erneut mit dem Authenticator-Code anmelden und erneut versuchen.",
        disabled: "Die Zwei-Faktor-Authentifizierung wurde deaktiviert.",
        loading: "Wird geladen…",
        enabledTitle: "Google Authenticator ist aktiviert",
        enabledBody: "Beim nächsten Login wird ein 6-stelliger Code verlangt.",
        disable: "2FA deaktivieren",
        scanHint: "Du kannst den QR-Code nicht scannen? Gib diesen Schlüssel manuell ein:",
        codeLabel: "Code aus der App",
        verifying: "Prüfung…",
        activate: "2FA aktivieren",
        cancel: "Abbrechen",
        recommendTitle: "Empfohlener zusätzlicher Schutz",
        recommendBody: "Scanne den QR-Code mit Google Authenticator, Microsoft Authenticator oder einer anderen TOTP-kompatiblen App.",
        setup: "Google Authenticator einrichten",
      }
    : {
        loadStateError: "Състоянието на двуфакторната защита не можа да бъде заредено.",
        startError: "Настройката не можа да бъде стартирана.",
        startErrorRetry: "Настройката не можа да бъде стартирана. Опитай отново.",
        invalidCode: "Въведи валиден 6-цифрен код.",
        verifyError: "Кодът е грешен или е изтекъл. Въведи текущия код от приложението.",
        enabled: "Двуфакторната защита е активирана успешно.",
        disableConfirm: "Да изключим ли двуфакторната защита за този профил?",
        disableError: "Защитата не можа да бъде изключена. Влез отново с Authenticator кода и опитай пак.",
        disabled: "Двуфакторната защита е изключена.",
        loading: "Зареждане…",
        enabledTitle: "Google Authenticator е активиран",
        enabledBody: "При следващ вход ще бъде поискан 6-цифрен код.",
        disable: "Изключи 2FA",
        scanHint: "Не можеш да сканираш? Въведи този ключ ръчно:",
        codeLabel: "Код от приложението",
        verifying: "Проверка…",
        activate: "Активирай 2FA",
        cancel: "Отказ",
        recommendTitle: "Препоръчителна допълнителна защита",
        recommendBody: "Сканирай QR код с Google Authenticator, Microsoft Authenticator или друга TOTP съвместима програма.",
        setup: "Настрой Google Authenticator",
      }
  const [activeFactorId, setActiveFactorId] = useState<string | null>(null)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [code, setCode] = useState("")
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    createClient().auth.mfa.listFactors().then(({ data, error: factorsError }) => {
      if (!active) return
      const factor = data?.totp.find((item) => item.status === "verified")
      if (factorsError) setError(copy.loadStateError)
      setActiveFactorId(factor?.id ?? null)
      setLoading(false)
    })
    return () => { active = false }
  }, [copy.loadStateError])

  async function startEnrollment() {
    setLoading(true)
    setError(null)
    setMessage(null)
    const supabase = createClient()
    const factors = await supabase.auth.mfa.listFactors()
    if (factors.error) {
      setError(copy.startError)
      setLoading(false)
      return
    }

    for (const factor of factors.data.all.filter((item) => item.factor_type === "totp" && item.status === "unverified")) {
      await supabase.auth.mfa.unenroll({ factorId: factor.id })
    }

    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Google Authenticator" })
    if (enrollError) {
      setError(copy.startErrorRetry)
    } else {
      setEnrollment({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret })
    }
    setLoading(false)
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enrollment || !/^\d{6}$/.test(code)) {
      setError(copy.invalidCode)
      return
    }

    setLoading(true)
    setError(null)
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrollment.id, code })
    if (verifyError) {
      setError(copy.verifyError)
    } else {
      setActiveFactorId(enrollment.id)
      setEnrollment(null)
      setCode("")
      setMessage(copy.enabled)
    }
    setLoading(false)
  }

  async function disable() {
    if (!activeFactorId || !window.confirm(copy.disableConfirm)) return
    setLoading(true)
    setError(null)
    setMessage(null)
    const { error: unenrollError } = await createClient().auth.mfa.unenroll({ factorId: activeFactorId })
    if (unenrollError) setError(copy.disableError)
    else {
      setActiveFactorId(null)
      setMessage(copy.disabled)
    }
    setLoading(false)
  }

  if (loading && !enrollment && !activeFactorId) {
    return (
      <p role="status" className="mt-6 flex items-center gap-3 rounded-2xl border border-border bg-foreground/5 p-4 text-sm text-foreground">
        <Loader2 className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
        {copy.loading}
      </p>
    )
  }

  return (
    <div className="mt-6">
      {activeFactorId ? (
        <div className={cn(insetClass, "border-success/40")}>
          <div className="flex items-center gap-3"><CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" /><p className="font-semibold text-foreground">{copy.enabledTitle}</p></div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.enabledBody}</p>
          <button type="button" className={cn("btn-glass mt-4 w-full justify-center sm:w-auto", actionDisabled)} disabled={loading} onClick={disable}>{copy.disable}</button>
        </div>
      ) : enrollment ? (
        <form onSubmit={verify} className="space-y-5">
          <div className={cn(insetClass, "text-center")}>
            {/* Supabase returns the QR code as a data URL for authenticator apps. The white tile keeps it scannable in the dark theme. */}
            <div className="mx-auto w-fit max-w-full rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/10">
              <img src={enrollment.qrCode} alt={de ? "QR-Code für Google Authenticator" : "QR код за Google Authenticator"} className="block size-48 max-w-full sm:size-52" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground">{copy.scanHint}</p>
            <code className="mt-2 block break-all rounded-xl border border-border bg-foreground/5 p-3 text-sm text-foreground">{enrollment.secret}</code>
          </div>
          <div className="space-y-2">
            <Label htmlFor="enrollment-code" className="text-foreground">{copy.codeLabel}</Label>
            <Input id="enrollment-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="123456" required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="h-12 rounded-xl border-border bg-foreground/5 text-center text-lg tabular-nums tracking-[0.3em] text-foreground md:text-lg" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" className={cn("btn-brand w-full justify-center sm:w-auto", actionDisabled)} disabled={loading}>{loading ? copy.verifying : copy.activate}</button>
            <button type="button" className={cn("btn-glass w-full justify-center sm:w-auto", actionDisabled)} disabled={loading} onClick={() => { setEnrollment(null); setCode(""); setError(null) }}>{copy.cancel}</button>
          </div>
        </form>
      ) : (
        <div className={insetClass}>
          <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" /><div><p className="font-semibold text-foreground">{copy.recommendTitle}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.recommendBody}</p></div></div>
          <button type="button" className={cn("btn-brand mt-4 w-full justify-center sm:w-auto", actionDisabled)} disabled={loading} onClick={startEnrollment}>{copy.setup}</button>
        </div>
      )}
      {message && <p role="status" className="mt-4 flex items-start gap-3 rounded-2xl border border-success/40 bg-success/10 p-4 text-sm text-foreground"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />{message}</p>}
      {error && <p role="alert" className="mt-4 flex items-start gap-3 rounded-2xl border border-destructive/50 bg-destructive/10 p-4 text-sm text-foreground"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />{error}</p>}
    </div>
  )
}
