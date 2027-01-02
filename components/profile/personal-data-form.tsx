"use client"

import Link from "next/link"
import { useState } from "react"
import { ArrowLeft, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GlassCard } from "@/components/ui/desk"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLanguage } from "@/lib/i18n/language-context"
import { BIRTH_DATE_MIN, PHONE_MAX, type PersonalData } from "@/lib/profile/personal"
import { savePersonalData } from "@/lib/profile/personal-actions"

/** `withContact` is false while the birth date and phone columns do not exist yet. */
export function PersonalDataForm({ initial, withContact }: { initial: PersonalData; withContact: boolean }) {
  const { locale, t } = useLanguage()
  const copy = t.profile.personal
  const [form, setForm] = useState(initial)
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setMessage("")
    try {
      const { firstName, lastName, birthDate, phone } = form
      const result = await savePersonalData(withContact ? { firstName, lastName, birthDate, phone } : { firstName, lastName })
      setMessage(result.ok ? copy.saved : copy.errors[result.error])
    } catch {
      setMessage(copy.errors.save)
    } finally {
      setSaving(false)
    }
  }

  function field(key: keyof PersonalData, label: string, input: React.ComponentProps<"input">) {
    return (
      <div>
        <Label htmlFor={key}>{label}</Label>
        <Input
          id={key}
          className="mt-2 h-11"
          value={form[key]}
          onChange={(event) => {
            setForm({ ...form, [key]: event.target.value })
            setMessage("")
          }}
          {...input}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/${locale}/dashboard`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[color:var(--text)] underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" /> {t.profile.back}
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{copy.title}</h1>
      <GlassCard hover={false} className="mt-6">
        <form onSubmit={save} className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {field("firstName", copy.firstName, { required: true, maxLength: 100, autoComplete: "given-name" })}
            {field("lastName", copy.lastName, { required: true, maxLength: 100, autoComplete: "family-name" })}
            {withContact ? (
              <>
                {field("birthDate", copy.birthDate, { type: "date", min: BIRTH_DATE_MIN, max: new Date().toISOString().slice(0, 10), autoComplete: "bday" })}
                {field("phone", copy.phone, { type: "tel", maxLength: PHONE_MAX, autoComplete: "tel", placeholder: "+49 151 2345678" })}
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[color:var(--text-muted)]" aria-live="polite">{message}</p>
            <Button type="submit" disabled={saving}><Save className="mr-2 h-4 w-4" /> {copy.save}</Button>
          </div>
        </form>
      </GlassCard>
    </div>
  )
}
