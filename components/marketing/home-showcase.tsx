"use client"

import Link from "next/link"
import { ArrowRight, Pause, Play } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { premiumHomeCopy } from "@/lib/home/premium-copy"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { ChatExample } from "@/components/marketing/home-3d/chat-example"
import { RedheadSection } from "@/components/marketing/home-3d/redhead-section"
import { TechStrip } from "@/components/marketing/home-3d/tech-strip"
import { VoiceCards } from "@/components/marketing/home-3d/voice-cards"
import { liveVoiceScripts } from "@/lib/voice/guide-scripts"
import { VoicePlayerProvider, useVoicePlayer } from "@/components/voice/voice-player"

/**
 * Home page below the hero (approved by the owner 2027-01-02): the voice strip, the functions and the
 * phone agent as a moving 3D strip, RED HEAD, the chat examples, the technology strip and the
 * closing call. Frozen functions (MVP freeze) are not offered: the cards come from `liveVoiceScripts()`.
 */
function VoiceStrip() {
  const { locale } = useLanguage()
  const { playing, toggle, failed } = useVoicePlayer()
  const copy = homeVoiceCopy[locale]
  const intro = liveVoiceScripts().find((script) => script.id === "overview")
  if (!intro) return null
  const active = playing === intro.id
  return (
    <section aria-labelledby="home-voice-title" className="relative px-6 pt-4 sm:px-10 lg:px-16">
      <div className="h3d-card mx-auto flex max-w-[1100px] items-center gap-4 p-4 sm:gap-6 sm:p-6">
        <button
          type="button"
          onClick={() => toggle(intro)}
          aria-pressed={active}
          aria-label={`${active ? copy.pause : copy.listen}: ${copy.stripTitle}`}
          className="h3d-play grid size-16 shrink-0 place-items-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--ring)]"
        >
          {active ? <Pause className="size-7" fill="currentColor" aria-hidden="true" /> : <Play className="size-7 translate-x-0.5" fill="currentColor" aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="home-voice-title" className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">{copy.stripTitle}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground sm:text-base">{copy.stripLine}</p>
          <div className="h3d-wave mt-2" data-playing={active ? "true" : "false"} aria-hidden="true">
            {Array.from({ length: 36 }, (_, index) => (
              <i key={index} style={{ height: `${6 + Math.abs(Math.sin(index * 0.7) * 20 + Math.cos(index * 0.31) * 8)}px`, animationDelay: `${(index % 9) * 90}ms` }} />
            ))}
          </div>
        </div>
      </div>
      {failed ? <p role="status" className="mx-auto mt-3 max-w-[1100px] text-sm text-muted-foreground">{copy.failed}</p> : null}
    </section>
  )
}

function Closing() {
  const { locale } = useLanguage()
  const copy = premiumHomeCopy[locale]
  return (
    <section aria-labelledby="home-cta-title" className="relative px-6 pb-24 pt-6 sm:px-10 lg:px-16">
      <div className="h3d-card mx-auto flex max-w-3xl flex-col items-center gap-5 px-6 py-12 text-center sm:px-12">
        <h2 id="home-cta-title" className="font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-foreground">
          {copy.ctaTitle}
        </h2>
        <p className="text-base leading-7 text-muted-foreground sm:text-lg">{copy.ctaLine}</p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link href={localizedPath("/auth/sign-up", locale)} className="btn-brand">
            {copy.ctaPrimary}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href={localizedPath("/pricing", locale)} className="btn-glass">
            {copy.ctaSecondary}
          </Link>
        </div>
      </div>
    </section>
  )
}

export function HomeShowcase() {
  const { locale } = useLanguage()
  return (
    <VoicePlayerProvider locale={locale}>
      <div className="home-flow h3d-stage text-foreground">
        <span className="h3d-glow h3d-glow--a" aria-hidden="true" />
        <span className="h3d-glow h3d-glow--b" aria-hidden="true" />
        <span className="h3d-glow h3d-glow--c" aria-hidden="true" />
        <VoiceStrip />
        <VoiceCards />
        <RedheadSection />
        <ChatExample />
        <TechStrip />
        <Closing />
      </div>
    </VoicePlayerProvider>
  )
}
