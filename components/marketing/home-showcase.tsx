"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Pause, Play } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { premiumHomeCopy } from "@/lib/home/premium-copy"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { RedheadSection } from "@/components/marketing/home-3d/redhead-section"
import { TechStrip } from "@/components/marketing/home-3d/tech-strip"
import { VoiceCards } from "@/components/marketing/home-3d/voice-cards"
import { liveVoiceScripts } from "@/lib/voice/guide-scripts"
import { VoicePlayerProvider, useVoicePlayer } from "@/components/voice/voice-player"

/**
 * Home page below the hero (approved by the owner 2027-01-02): the voice strip, the functions and the
 * phone agent as a moving 3D strip, RED HEAD, the chat example, the agent, the technology strip and the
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

const headline = "font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-balance text-foreground"

function ChatExample() {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale].chat
  return (
    <section aria-labelledby="home-chat-title" className="relative px-6 py-14 sm:px-10 sm:py-20 lg:px-16">
      <div className="mx-auto grid max-w-[1180px] items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-16">
        <div className="h3d-card flex flex-col gap-4 p-4 sm:p-6 md:order-first max-md:order-last">
          <p lang={copy.messageLang} className="h3d-bubble max-w-[85%] self-end rounded-[20px_20px_6px_20px] px-4 py-3 text-base text-white">{copy.message}</p>
          <div lang="de" className="space-y-2.5 rounded-2xl border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-5 py-4 text-sm leading-6 text-foreground sm:text-base">
            <p className="font-semibold">Urlaubsantrag</p>
            <p>Sehr geehrte Damen und Herren,</p>
            <p>hiermit beantrage ich Urlaub vom 12.01.2027 bis zum 23.01.2027. Bitte bestätigen Sie mir den Urlaub kurz per E-Mail.</p>
            <p>Mit freundlichen Grüßen</p>
          </div>
          <p className="flex items-center gap-3 rounded-2xl border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] p-3 text-sm font-semibold leading-6 text-foreground sm:text-base">
            <Image src="/brand/home-3d/redhead.webp" alt="" width={84} height={50} unoptimized className="shrink-0 drop-shadow-lg" />
            {copy.checked}
          </p>
        </div>
        <div>
          <h2 id="home-chat-title" className={headline}>{copy.title}</h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">{copy.line}</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {copy.topics.map((topic) => (
              <li key={topic} className="rounded-full border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-4 py-2 text-sm font-medium text-foreground">{topic}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function PhoneAgent() {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale].agent
  return (
    <section id="home-agent" aria-labelledby="home-agent-title" className="relative scroll-mt-24 px-6 py-10 sm:px-10 lg:px-16">
      <div className="h3d-card mx-auto grid max-w-[1180px] items-center gap-8 p-6 sm:p-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <span className="inline-block rounded-full border border-[color:var(--primary-text)] px-3.5 py-1 text-sm font-semibold text-[color:var(--primary-text)]">{copy.soon}</span>
          <h2 id="home-agent-title" className={`mt-4 ${headline}`}>{copy.title}</h2>
        </div>
        <ol className="divide-y divide-[color:var(--h3d-edge)]">
          {copy.roles.map((role) => (
            <li key={role.who} className="grid gap-x-3 py-4 sm:grid-cols-[7em_minmax(0,1fr)]">
              <b className="font-semibold text-foreground">{role.who}</b>
              <span className="text-foreground">{role.does}</span>
            </li>
          ))}
        </ol>
      </div>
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
        <PhoneAgent />
        <TechStrip />
        <Closing />
      </div>
    </VoicePlayerProvider>
  )
}
