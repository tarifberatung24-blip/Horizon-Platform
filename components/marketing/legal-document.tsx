import Link from "next/link"
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import type { Locale } from "@/i18n/routing"
import { legalProfile, legalAddress } from "@/lib/legal-profile"

export type LegalPageKind = "impressum" | "datenschutz" | "avv" | "subprocessors"

type LegalSection = {
  title: string
  paragraphs?: string[]
  bullets?: string[]
}

type LegalField = {
  label: string
  value: string
  href?: string
}

type LegalTable = {
  caption: string
  headers: string[]
  rows: string[][]
}

type LegalPageCopy = {
  title: string
  metaDescription: string
  description: string
  fields?: LegalField[]
  sections?: LegalSection[]
  english?: LegalSection
  table?: LegalTable
}

export async function legalPageMetadata(locale: Locale, kind: LegalPageKind): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "legal" })
  const copy = t.raw(kind) as unknown as LegalPageCopy
  return {
    title: copy.title,
    description: copy.metaDescription,
  }
}

/** Documents that still have open fields and must not read as final. */
const DRAFT_KINDS: ReadonlySet<LegalPageKind> = new Set<LegalPageKind>(["avv"])

const URL_PATTERN = /(https:\/\/[^\s]+)/

/** Copy is plain text; a full https address inside it becomes a link. */
function linkify(text: string) {
  return text.split(URL_PATTERN).map((part, index) =>
    index % 2 === 1 ? (
      <a
        key={index}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-primary underline-offset-4 hover:underline"
      >
        {part}
      </a>
    ) : (
      part
    ),
  )
}

export async function LegalDocument({
  locale,
  kind,
}: {
  locale: Locale
  kind: LegalPageKind
}) {
  const t = await getTranslations({ locale, namespace: "legal" })
  const copy = t.raw(kind) as unknown as LegalPageCopy
  const legalFields: LegalField[] = [
    { label: locale === "de" ? "Betreiber" : "Оператор", value: legalProfile.businessName },
    { label: locale === "de" ? "Vertreten durch" : "Представляван от", value: legalProfile.representative },
    { label: locale === "de" ? "Anschrift" : "Адрес", value: legalAddress().join(", ") },
    { label: locale === "de" ? "Telefon" : "Телефон", value: legalProfile.phone },
    { label: locale === "de" ? "Kontaktperson" : "Лице за контакт", value: legalProfile.contactPerson },
    { label: "E-Mail", value: legalProfile.email, href: `mailto:${legalProfile.email}` },
    { label: "WhatsApp", value: locale === "de" ? "Per WhatsApp schreiben" : "Пишете ни във WhatsApp", href: legalProfile.whatsappUrl },
    { label: locale === "de" ? "USt-IdNr. gemäß § 27a UStG" : "ДДС номер съгласно § 27a UStG", value: legalProfile.vatId },
    { label: locale === "de" ? "Berufsbezeichnung" : "Професионално звание", value: legalProfile.occupation },
    { label: locale === "de" ? "Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV und technische Umsetzung" : "Отговорник за съдържанието по § 18, ал. 2 MStV и техническата реализация", value: locale === "de"
      ? `${legalProfile.responsibleContentName}, Telefon ${legalProfile.responsibleContentPhone}, Anschrift wie oben`
      : `${legalProfile.responsibleContentName}, телефон ${legalProfile.responsibleContentPhone}, адресът е посочен по-горе` },
  ]
  const address = legalAddress().join(", ")
  const profileSentence = locale === "de"
    ? `${legalProfile.businessName}, vertreten durch ${legalProfile.representative}, ${address}; ${legalProfile.email}; Telefon ${legalProfile.phone}`
    : `${legalProfile.businessName}, представляван от ${legalProfile.representative}, ${address}; ${legalProfile.email}; телефон ${legalProfile.phone}`
  const fillPlaceholders = (text: string) => text
    .replaceAll("{{LEGAL_PROFILE_CONTROLLER}}", profileSentence)
    .replaceAll("{{LEGAL_PROFILE_CONTRACTOR}}", profileSentence)
  const publicSections = copy.sections?.map((section) => ({
    ...section,
    paragraphs: section.paragraphs?.map(fillPlaceholders),
    bullets: section.bullets?.map(fillPlaceholders),
  }))

  return (
    <main className="min-h-screen bg-background px-4 py-12 text-foreground sm:py-16">
      <article className="paper mx-auto flex max-w-5xl flex-col gap-8 px-5 py-7 sm:px-9 sm:py-10">
        <header className="flex flex-col gap-4">
          {DRAFT_KINDS.has(kind) ? (
            <p className="w-fit rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-sm font-semibold text-amber-800 dark:text-amber-200">
              {t("draftNotice")}
            </p>
          ) : null}
          <div className="flex flex-col gap-2">
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {copy.title}
            </h1>
            <p className="max-w-3xl text-base leading-7 text-muted-foreground">
              {copy.description}
            </p>
          </div>
          <Link
            href={`/${locale}`}
            className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("backToHome")}
          </Link>
        </header>

        {(kind === "impressum" ? legalFields : copy.fields)?.length ? (
          <section className="flex flex-col gap-3 border-t border-border pt-6">
            <h2 className="text-xl font-semibold">{copy.title}</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              {(kind === "impressum" ? legalFields : copy.fields ?? []).map((field) => (
                <div key={field.label} className="rounded-lg border border-border p-4">
                  <dt className="text-sm font-semibold text-muted-foreground">{field.label}</dt>
                  <dd className="mt-2 break-words text-base">
                    {field.href ? (
                      <a
                        className="text-primary underline-offset-4 hover:underline"
                        href={field.href}
                        {...(field.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      >
                        {field.value}
                      </a>
                    ) : (
                      field.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {publicSections?.map((section) => (
          <section key={section.title} className="flex flex-col gap-3 border-t border-border pt-6">
            <h2 className="text-xl font-semibold">{section.title}</h2>
            {section.paragraphs?.map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line leading-7 text-muted-foreground">
                {linkify(paragraph)}
              </p>
            ))}
            {section.bullets?.length ? (
              <ul className="list-disc space-y-2 pl-6 leading-7 text-muted-foreground">
                {section.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}
              </ul>
            ) : null}
          </section>
        ))}

        {copy.english ? (
          <section lang="en" className="flex flex-col gap-3 border-t border-border pt-6">
            <h2 className="text-xl font-semibold">{copy.english.title}</h2>
            {copy.english.paragraphs?.map((paragraph, index) => (
              <p key={index} className="leading-7 text-muted-foreground">{linkify(paragraph)}</p>
            ))}
          </section>
        ) : null}

        {copy.table ? (
          <section className="flex flex-col gap-3 border-t border-border pt-6">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-sm sm:min-w-[900px]">
                <caption className="border-b border-border bg-muted/40 px-4 py-3 text-left font-semibold">
                  {copy.table.caption}
                </caption>
                <thead className="hidden bg-muted/50 sm:table-header-group">
                  <tr>
                    {copy.table.headers.map((header) => (
                      <th key={header} scope="col" className="border-b border-border px-4 py-3 align-top font-semibold">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="block sm:table-row-group">
                  {copy.table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="block border-b border-border p-4 last:border-b-0 sm:table-row sm:p-0">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="grid grid-cols-[minmax(7rem,32%)_1fr] gap-3 border-b border-border/60 py-3 last:border-b-0 sm:table-cell sm:border-b-0 sm:px-4 sm:py-4 sm:leading-6">
                          <span className="font-semibold text-foreground sm:hidden">{copy.table?.headers[cellIndex]}</span>
                          <span className="min-w-0 break-words text-muted-foreground">{cell}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {DRAFT_KINDS.has(kind) ? (
          <p className="border-t border-border pt-6 text-sm leading-6 text-muted-foreground">
            {t("closingNotice")}
          </p>
        ) : null}
      </article>
    </main>
  )
}
