"use client"

import Link from "next/link"
import { ArrowRight, Baby, Briefcase, Building2, Calculator, HandCoins, Mail, Pause, Play, type LucideIcon } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { premiumHomeCopy } from "@/lib/home/premium-copy"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { liveVoiceScripts, type VoiceScript } from "@/lib/voice/guide-scripts"
import { VoicePlayerProvider, useVoicePlayer } from "@/components/voice/voice-player"

/**
 * Home page below the hero (design C, chosen by the owner 2026-12-25): the voice strip right after
 * the hero, the live functions as 3D glass cards on a glowing background, each with its own
 * "listen" button, then three steps and the closing call. Frozen functions (MVP freeze) are not
 * offered: the cards come from `liveVoiceScripts()`.
 */
const icons: Record<string, LucideIcon> = {
  guide: Mail,
  jobs: Briefcase,
  benefits: HandCoins,
  kindergeld: Baby,
  steuer: Calculator,
  "welcome-desk": Building2,
}

function ListenButton({ script, className = "" }: { script: VoiceScript; className?: string }) {
  const { locale } = useLanguage()
  const { playing, toggle } = useVoicePlayer()
  const copy = homeVoiceCopy[locale]
  const active = playing === script.id
  const Icon = active ? Pause : Play
  return (
    <button
      type="button"
      onClick={() => toggle(script)}
      aria-pressed={active}
      aria-label={`${active ? copy.pause : copy.listen}: ${script.title[locale]}`}
      className={`relative z-10 inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-4 text-sm font-semibold text-foreground backdrop-blur-md transition hover:bg-[color:var(--h3d-chip-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)] ${className}`}
    >
      <Icon className="size-4" aria-hidden="true" fill="currentColor" />
      {active ? copy.pause : copy.listen}
    </button>
  )
}

function VoiceStrip() {
  const { locale } = useLanguage()
  const { playing, toggle, failed } = useVoicePlayer()
  const copy = homeVoiceCopy[locale]
  const intro = liveVoiceScripts().find((script) => script.id === "overview")
  if (!intro) return null
  const active = playing === intro.id
  return (
    <section aria-labelledby="home-voice-title" className="relative px-6 pt-4 sm:px-10 lg:px-16">
      <div className="h3d-card mx-auto flex max-w-[1100px] items-center gap-4 p-4 backdrop-blur-xl sm:gap-6 sm:p-6">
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

function FunctionCards() {
  const { locale } = useLanguage()
  const copy = homeVoiceCopy[locale]
  const scripts = liveVoiceScripts().filter((script) => script.href && copy.lines[script.id])
  return (
    <section aria-labelledby="home-functions-title" className="relative py-14 sm:py-20">
      <div className="mx-auto max-w-[1280px] px-6 sm:px-10 lg:px-16">
        <h2 id="home-functions-title" className="font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-foreground">
          {copy.functionsTitle}
        </h2>
      </div>
      <ul className="h3d-rail mx-auto mt-8 flex max-w-[1280px] snap-x gap-5 overflow-x-auto px-6 pb-8 sm:px-10 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3 lg:px-16">
        {scripts.map((script) => {
          const Icon = icons[script.id] ?? Mail
          return (
            <li key={script.id} className="w-[78%] max-w-[20rem] shrink-0 snap-start md:w-auto md:max-w-none">
              <div className="h3d-card flex h-full flex-col gap-4 p-5 backdrop-blur-xl sm:p-6">
                <span className="h3d-ico grid size-12 place-items-center rounded-2xl text-[color:var(--primary-text)]">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    <Link href={localizedPath(script.href ?? "/", locale)} className="h3d-link after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none">
                      {script.title[locale]}
                    </Link>
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.lines[script.id]}</p>
                </div>
                <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                  <ListenButton script={script} />
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--primary-text)]">
                    {copy.open}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Steps() {
  const { locale } = useLanguage()
  const copy = premiumHomeCopy[locale]
  return (
    <section aria-labelledby="home-steps-title" className="relative px-6 pb-14 sm:px-10 sm:pb-20 lg:px-16">
      <div className="mx-auto max-w-[1280px]">
        <h2 id="home-steps-title" className="font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-foreground">
          {copy.stepsTitle}
        </h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {copy.steps.map((step, index) => (
            <li key={step.title} className="h3d-card p-6 backdrop-blur-xl">
              <span className="font-display text-5xl font-extralight tabular-nums text-[color:var(--primary-text)]">{index + 1}</span>
              <h3 className="mt-3 text-lg font-semibold tracking-tight text-foreground">{step.title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.line}</p>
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
    <section aria-labelledby="home-cta-title" className="relative px-6 pb-24 sm:px-10 lg:px-16">
      <div className="h3d-card mx-auto flex max-w-3xl flex-col items-center gap-5 px-6 py-12 text-center backdrop-blur-xl sm:px-12">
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
        <FunctionCards />
        <Steps />
        <Closing />
      </div>
    </VoicePlayerProvider>
  )
}
