"use client"

import { ArrowRight } from "lucide-react"
import { GlassCard, PillButton } from "@/components/ui/desk"
import { FORM_FIELD_LABELS, type FormFields, type FormKind } from "@/lib/horizon/forms/form-fields"
import { storePrefill } from "@/lib/horizon/forms/prefill"
import { localizedPath } from "@/lib/i18n/routing"
import type { Locale } from "@/lib/i18n/dictionaries"

const copy = {
  kindergeld: {
    bg: { title: "Това е документ за Kindergeld", cta: "Попълни заявлението" },
    de: { title: "Das ist ein Dokument für Kindergeld", cta: "Antrag ausfüllen" },
    href: "/kindergeld",
  },
  steuer: {
    bg: { title: "Това е Lohnsteuerbescheinigung", cta: "Започни декларацията" },
    de: { title: "Das ist eine Lohnsteuerbescheinigung", cta: "Steuererklärung starten" },
    href: "/steuer?start=1",
  },
} as const

const note = { bg: "Прочетено на сървъра ни, без AI. Провери стойностите на следващата стъпка.", de: "Auf unserem Server gelesen, ohne KI. Prüfe die Werte im nächsten Schritt." }

/** Chat card for a wage tax statement or birth/registration certificate: shows what was read and opens the wizard filled. */
export function FormOfferCard({ form, fields, locale }: { form: FormKind; fields: FormFields; locale: Locale }) {
  const text = copy[form][locale]
  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <h3 className="text-sm font-semibold text-[color:var(--text)]">{text.title}</h3>
      <dl className="space-y-1">
        {Object.entries(fields).map(([id, value]) => (
          <div key={id} className="flex flex-wrap gap-x-2 text-sm">
            <dt className="text-[color:var(--text-muted)]">{(FORM_FIELD_LABELS[id] ?? { bg: id, de: id })[locale]}:</dt>
            <dd className="break-words font-medium text-[color:var(--text)]">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[color:var(--text-muted)]">{note[locale]}</p>
      <PillButton
        variant="accent"
        icon={ArrowRight}
        href={localizedPath(copy[form].href, locale)}
        onClick={() => storePrefill(form, fields)}
      >
        {text.cta}
      </PillButton>
    </GlassCard>
  )
}

const startCopy = {
  kindergeld: {
    bg: { title: "Ще те водя стъпка по стъпка до заявлението за Kindergeld", cta: "Започни" },
    de: { title: "Ich führe dich Schritt für Schritt zum Kindergeld-Antrag", cta: "Starten" },
  },
  steuer: {
    bg: { title: "Ще те водя стъпка по стъпка през данъчната декларация", cta: "Започни" },
    de: { title: "Ich führe dich Schritt für Schritt durch die Steuererklärung", cta: "Starten" },
  },
} as const

/** Chat card for a typed request ("Kindergeld", "данъчна декларация"): opens the matching assistant. */
export function AssistantStartCard({ form, locale }: { form: FormKind; locale: Locale }) {
  const text = startCopy[form][locale]
  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <h3 className="text-sm font-semibold text-[color:var(--text)]">{text.title}</h3>
      <PillButton variant="accent" icon={ArrowRight} href={localizedPath(copy[form].href, locale)}>
        {text.cta}
      </PillButton>
    </GlassCard>
  )
}
