"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, LockKeyhole, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { localizedPath } from "@/lib/i18n/routing"
import { publicSecurityItems } from "@/lib/legal/notices"
import type { Locale } from "@/lib/i18n/dictionaries"
import { BrandText } from "@/components/brand/horizon-wordmark"

type PublicLayerPageProps = { locale: Locale }

/** What is true of the checks in the code. Say nothing here that a test or the code does not hold. */
const checks = {
  bg: {
    title: "Сигурност и проверка",
    items: [
      "Телефонният помощник казва в началото, че е изкуствен интелект.",
      "Разговорът се записва само след „да“ от другата страна.",
      "Пълномощно подписваш само когато службата го поиска. Можеш да го отмениш.",
      "⛑️ Отделна проверка гледа всеки разговор и сумите и датите в обясненията на писма. Вижда се „проверено“ или „върнато с бележки“.",
    ],
    limit: "Проверката хваща познати грешки, но не замества твоя поглед върху важните срокове и суми.",
  },
  de: {
    title: "Sicherheit und Prüfung",
    items: [
      "Der Telefonassistent sagt gleich zu Beginn, dass er eine künstliche Intelligenz ist.",
      "Aufgezeichnet wird nur nach einem „Ja“ der anderen Seite.",
      "Eine Vollmacht unterschreibst du nur, wenn die Stelle sie verlangt. Du kannst sie widerrufen.",
      "⛑️ Eine eigene Prüfung schaut auf jedes Gespräch und auf Beträge und Daten in Brieferklärungen. Du siehst „geprüft“ oder „mit Anmerkungen zurück“.",
    ],
    limit: "Die Prüfung findet bekannte Fehler, ersetzt aber nicht deinen Blick auf wichtige Fristen und Beträge.",
  },
} as const

export function PublicLayerPage({ locale }: PublicLayerPageProps) {
  const isBg = locale === "bg"
  const content = isBg
      ? {
          title: "Сигурността е част от всеки следващ ход.",
          intro: "HORIZON е създаден да помага с чувствителни документи и административни въпроси, без да отнема контрола от теб.",
          items: publicSecurityItems.bg,
          cta: "Регистрация",
          secondary: "Свържи се с нас",
        }
      : {
          title: "Sicherheit gehört zu jedem nächsten Schritt.",
          intro: "HORIZON unterstützt dich bei sensiblen Dokumenten und Verwaltungsfragen, ohne dir die Kontrolle abzunehmen.",
          items: publicSecurityItems.de,
          cta: "Registrieren",
          secondary: "Kontakt aufnehmen",
        }

  const icons = [LockKeyhole, ShieldCheck, CheckCircle2]
  return (
    <main className="relative min-h-screen text-foreground">
      <div className="mx-auto max-w-[1440px] px-5 pt-28 pb-16 lg:px-8 md:pt-32 md:pb-24">
        <Link href={localizedPath("/", locale)} className="text-sm font-medium text-muted-foreground hover:text-foreground">
          {isBg ? "← Към началото" : "← Zur Startseite"}
        </Link>
        <section className="mt-10 max-w-3xl">
          <h1 className="text-balance text-4xl font-black tracking-[-0.05em] md:text-6xl">{content.title}</h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-8 text-muted-foreground"><BrandText text={content.intro} /></p>
        </section>
        <section className="mt-16 grid gap-4 md:grid-cols-3" aria-label={content.title}>
          {content.items.map(([title, description], index) => {
            const Icon = icons[index]
            return <article key={title} className="paper flex h-full items-start gap-4 p-7 md:p-8">
              <Icon className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex items-baseline gap-4">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">0{index + 1}</span>
                  <h2 className="text-xl font-bold">{title}</h2>
                </div>
                <p className="mt-3 text-sm leading-7 text-muted-foreground"><BrandText text={description} /></p>
              </div>
            </article>
          })}
        </section>
        <section id="pruefung" className="paper mt-4 p-7 md:p-8" aria-labelledby="pruefung-title">
          <h2 id="pruefung-title" className="text-xl font-bold">{checks[locale].title}</h2>
          <ul className="mt-4 space-y-3">
            {checks[locale].items.map((item) => <li key={item} className="flex items-start gap-3 text-sm leading-7 text-muted-foreground">
              <CheckCircle2 className="mt-1.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span>{item}</span>
            </li>)}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">{checks[locale].limit}</p>
        </section>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link href={localizedPath("/auth/sign-up", locale)}>{content.cta}<ArrowRight className="ml-1 size-4" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href={localizedPath("/contact", locale)}>{content.secondary}</Link></Button>
        </div>
      </div>
    </main>
  )
}

export function PublicSecurityPage({ locale }: { locale: Locale }) { return <PublicLayerPage locale={locale} /> }
