"use client"

import Link from "next/link"
import { useState } from "react"
import { ArrowLeft, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GlassCard } from "@/components/ui/desk"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { useLanguage } from "@/lib/i18n/language-context"
import { PREFER_NOT_TO_SAY, profileCompleteness, type ProfileDeclined, type ProfileFieldKey, type ProfileFormValues } from "@/lib/profile/completeness"

type Profile = { employment_status: string | null; household_size: number | null; monthly_income: number | null; monthly_fixed_costs: number | null; completeness: number } | null

export function ProfileForm({ userId, initialProfile }: { userId: string; initialProfile: Profile }) {
  const { locale, t } = useLanguage()
  const copy = t.profile
  const [form, setForm] = useState<ProfileFormValues>({
    employment_status: initialProfile?.employment_status === PREFER_NOT_TO_SAY ? "" : initialProfile?.employment_status ?? "",
    household_size: initialProfile?.household_size?.toString() ?? "",
    monthly_income: initialProfile?.monthly_income?.toString() ?? "",
    monthly_fixed_costs: initialProfile?.monthly_fixed_costs?.toString() ?? "",
  })
  // Only the employment answer can be remembered across visits (no new column): it is stored as
  // a marker value. The numbers are saved empty when declined.
  const [declined, setDeclined] = useState<ProfileDeclined>({
    employment_status: initialProfile?.employment_status === PREFER_NOT_TO_SAY,
    household_size: false,
    monthly_income: false,
    monthly_fixed_costs: false,
  })
  const [message, setMessage] = useState("")
  const completeness = profileCompleteness(form, declined)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const supabase = createClient()
    const employment = declined.employment_status ? PREFER_NOT_TO_SAY : form.employment_status.trim() || null
    const number = (key: ProfileFieldKey) => (!declined[key] && form[key] !== "" ? Number(form[key]) : null)
    const { error } = await supabase.from("profiles").upsert({
      id: userId,
      employment_status: employment,
      household_size: number("household_size"),
      monthly_income: number("monthly_income"),
      monthly_fixed_costs: number("monthly_fixed_costs"),
      completeness,
      updated_at: new Date().toISOString(),
    })
    setMessage(error ? copy.saveError : copy.saved)
  }

  function field(key: ProfileFieldKey, label: string, hint: string, input: { type?: string; min?: string; step?: string; placeholder?: string }) {
    const hintId = `${key}-hint`
    return (
      <div>
        <Label htmlFor={key}>{label}</Label>
        <p id={hintId} className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">{hint}</p>
        <Input
          id={key}
          className="mt-2"
          aria-describedby={hintId}
          disabled={declined[key]}
          value={declined[key] ? "" : form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
          {...input}
        />
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm text-[color:var(--text)]">
          <input
            type="checkbox"
            className="size-4 accent-[var(--accent)]"
            checked={declined[key]}
            onChange={(event) => setDeclined({ ...declined, [key]: event.target.checked })}
          />
          {copy.preferNot}
        </label>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/${locale}/dashboard`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[color:var(--text)] underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" /> {copy.back}
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{copy.title}</h1>
      <p className="mt-3 leading-7 text-[color:var(--text-muted)]">{copy.description}</p>
      <GlassCard hover={false} className="mt-8">
        <form onSubmit={save} className="space-y-6">
          {field("employment_status", copy.employment, copy.employmentHint, { placeholder: copy.employmentPlaceholder })}
          {field("household_size", copy.household, copy.householdHint, { type: "number", min: "1" })}
          <div className="grid gap-6 sm:grid-cols-2">
            {field("monthly_income", copy.income, copy.incomeHint, { type: "number", min: "0", step: "0.01" })}
            {field("monthly_fixed_costs", copy.fixedCosts, copy.fixedCostsHint, { type: "number", min: "0", step: "0.01" })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-[color:var(--text-muted)]">{copy.completeness}: <span className="font-semibold tabular-nums text-[color:var(--text)]">{completeness}%</span></p>
              <p className="text-sm text-[color:var(--text-muted)]" aria-live="polite">{message}</p>
            </div>
            <Button type="submit"><Save className="mr-2 h-4 w-4" /> {copy.save}</Button>
          </div>
        </form>
      </GlassCard>
    </div>
  )
}
