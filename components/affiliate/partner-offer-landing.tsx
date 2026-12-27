"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandText } from "@/components/brand/horizon-wordmark"
import { FillPrep } from "@/components/affiliate/fill-prep"
import { PartnerWidget } from "@/components/affiliate/partner-widget"
import { check24Widgets, offerPageCopy } from "@/components/affiliate/partner-offers-content"
import { trackFunnel } from "@/lib/affiliate/funnel"
import { affiliateDisclosureFor } from "@/lib/affiliate-disclosure"
import type { Locale } from "@/lib/i18n/dictionaries"
import { localizedPath } from "@/lib/i18n/routing"

/**
 * Landing page for the Strom and Gas calculators (CHECK24 widget, loaded only
 * after a click) and for DSL (deeplink through /go/dsl, so the click is stored).
 * Same paper surfaces and tokens as the Kfz landing page.
 */
export function PartnerOfferLanding({
  product,
  locale,
  isOffered,
}: {
  product: "strom" | "gas" | "dsl"
  locale: Locale
  isOffered: boolean
}) {
  const copy = offerPageCopy[product][locale]
  const fillProduct = product === "dsl" ? null : product
  const widget = fillProduct ? check24Widgets[fillProduct] : null

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 px-5 py-12 sm:px-8 md:py-16">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary"><BrandText text={copy.eyebrow} /></p>
        <h1 className="mt-5 max-w-3xl text-balance text-4xl font-black leading-[1.05] tracking-[-0.04em] text-foreground sm:text-5xl">
          <BrandText text={copy.title} />
        </h1>
        <p className="mt-5 max-w-2xl text-pretty text-base leading-8 text-muted-foreground sm:text-lg"><BrandText text={copy.lead} /></p>
        <ul className="mt-6 flex flex-col gap-3">
          {copy.bullets.map((bullet) => (
            <li key={bullet} className="flex gap-3 text-sm leading-6 text-foreground">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
        {widget ? (
          <div className="mt-8">
            <Button asChild size="lg">
              <a href="#calculator">
                {copy.widget.loadCta}
                <ArrowRight data-icon="inline-end" />
              </a>
            </Button>
          </div>
        ) : null}
      </header>

      {widget && fillProduct ? (
        <section aria-label={copy.widget.eyebrow}>
          <FillPrep product={fillProduct} locale={locale} />
        </section>
      ) : null}

      <section id="calculator" className="scroll-mt-24" aria-labelledby={`${product}-calculator`}>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary"><BrandText text={copy.widget.eyebrow} /></p>
        <h2 id={`${product}-calculator`} className="mt-4 text-balance text-3xl font-black tracking-[-0.04em] text-foreground md:text-4xl">
          <BrandText text={copy.widget.title} />
        </h2>
        <p className="mt-4 max-w-3xl text-pretty text-base leading-7 text-muted-foreground"><BrandText text={copy.widget.intro} /></p>
        <div className="mt-8">
          {widget ? (
            <PartnerWidget
              copy={copy.widget}
              containerId={widget.containerId}
              src={widget.src}
              onLoad={() => fillProduct && trackFunnel("widget_load", fillProduct, locale)}
              attributes={{ "data-scrollto": "begin", "data-tracking": `horizon_${product}_${locale}` }}
            />
          ) : (
            <div className="paper paper-inset flex flex-col items-start gap-4 p-6">
              <p className="text-sm leading-7 text-muted-foreground"><BrandText text={copy.widget.privacy} /></p>
              {isOffered ? (
                <Button asChild size="lg">
                  <a href="/go/dsl" rel="sponsored noopener" target="_blank">
                    <BrandText text={copy.widget.loadCta} />
                    <ExternalLink data-icon="inline-end" />
                  </a>
                </Button>
              ) : (
                <p className="text-sm font-semibold text-foreground">
                  {locale === "bg" ? "Партньорската връзка се настройва." : "Der Partnerlink wird gerade eingerichtet."}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="mt-6 border-t border-border pt-5">
          <Link href={localizedPath("/contact", locale)} className="text-sm font-semibold text-primary hover:underline">
            {locale === "bg" ? "Свържи се с нас" : "Kontakt aufnehmen"}
          </Link>
        </div>
      </section>

      <section className="max-w-4xl">
        <div className="paper p-5 text-sm leading-7 text-muted-foreground"><BrandText text={copy.notice} /></div>
        <p className="mt-6 max-w-3xl border-l-2 border-primary pl-4 text-sm leading-7 text-foreground">
          <BrandText text={affiliateDisclosureFor(locale)} official />
        </p>
      </section>
    </div>
  )
}
