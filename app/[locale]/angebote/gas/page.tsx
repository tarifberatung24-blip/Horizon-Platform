import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PartnerOfferLanding } from "@/components/affiliate/partner-offer-landing"
import { offerPageCopy } from "@/components/affiliate/partner-offers-content"
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/dictionaries"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const meta = offerPageCopy.gas[isLocale(locale) ? locale : defaultLocale].meta
  return { title: meta.title, description: meta.description }
}

export default async function GasOfferPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params
  if (!isLocale(rawLocale)) notFound()
  const locale: Locale = rawLocale

  return (
    <main className="min-h-screen bg-background text-foreground">
      <PartnerOfferLanding product="gas" locale={locale} isOffered={false} />
    </main>
  )
}
