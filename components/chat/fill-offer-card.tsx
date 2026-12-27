"use client"

import { useEffect } from "react"
import { ExternalLink } from "lucide-react"
import { FillCard } from "@/components/affiliate/fill-card"
import { fillCardCopy } from "@/components/affiliate/partner-offers-content"
import { GlassCard, PillButton } from "@/components/ui/desk"
import { affiliateDisclosureFor } from "@/lib/affiliate-disclosure"
import { fillProductPath } from "@/lib/affiliate/fill-card"
import { trackFunnel } from "@/lib/affiliate/funnel"
import { localizedPath } from "@/lib/i18n/routing"
import type { FillOffer } from "@/lib/chat/document-router"
import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * Chat card for a scanned Kfz document or energy bill: the fill card for the
 * partner calculator plus a "compare and sign" link. No prices or savings are
 * shown; the contract is concluded with the partner. The advertising disclosure
 * is always present.
 */
export function FillOfferCard({ offer, locale }: { offer: FillOffer; locale: Locale }) {
  const copy = fillCardCopy[locale]
  useEffect(() => {
    trackFunnel("chat_card_shown", offer.product, locale)
  }, [offer.product, locale])
  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-4 self-start rounded-bl-md p-4">
      <FillCard rows={offer.rows} product={offer.product} locale={locale} variant="glass" />
      <div className="space-y-2 border-t border-white/60 pt-4">
        <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.offerTitle}</h3>
        <p className="text-xs leading-6 text-[color:var(--text-muted)]">{copy.offerNote}</p>
        <PillButton href={localizedPath(fillProductPath(offer.product), locale)} icon={ExternalLink} variant="accent">
          {copy.offerCta}
        </PillButton>
        <p className="text-xs leading-6 text-[color:var(--text-muted)]">{affiliateDisclosureFor(locale)}</p>
      </div>
    </GlassCard>
  )
}
