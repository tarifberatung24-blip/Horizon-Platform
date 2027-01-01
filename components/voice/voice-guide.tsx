"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Pause, Play } from "lucide-react"
import { GlassCard, AccentCard, PillButton } from "@/components/ui/desk"
import { voiceAudioPath, type VoiceScript } from "@/lib/voice/guide-scripts"
import type { Locale } from "@/lib/i18n/dictionaries"

const copy = {
  bg: {
    title: "Чуй какво мога",
    sub: "Кратко и ясно, с глас. Натисни и слушай.",
    play: "Слушай",
    pause: "Пауза",
    open: "Отвори",
    unavailable: "Звукът не може да се пусне на това устройство.",
  },
  de: {
    title: "Hör, was ich kann",
    sub: "Kurz und klar, mit Stimme. Drücken und zuhören.",
    play: "Anhören",
    pause: "Pause",
    open: "Öffnen",
    unavailable: "Der Ton kann auf diesem Gerät nicht abgespielt werden.",
  },
} as const

/** Picks a speech voice for the language; used only while no recorded file exists. */
function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(lang))
  return voices.find((voice) => /female|daria|katja|anna|natural|online/i.test(voice.name)) ?? voices[0] ?? null
}

function startAudio(
  ref: { current: HTMLAudioElement | null },
  src: string,
  onEnded: () => void,
  onFallback: () => void,
) {
  const audio = ref.current ?? new Audio()
  ref.current = audio
  audio.src = src
  audio.onended = onEnded
  audio.onerror = onFallback
  audio.play().catch(onFallback)
}

export function VoiceGuide({ locale, scripts, embedded = false, onOpen }: {
  locale: Locale
  scripts: readonly VoiceScript[]
  embedded?: boolean
  /** Inside the chat: opens the service there; returns false when it has to open as a page. */
  onOpen?: (scriptId: string) => boolean
}) {
  const t = copy[locale]
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const stop = useCallback(() => {
    audioRef.current?.pause()
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
    setPlaying(null)
  }, [])

  useEffect(() => stop, [stop])

  const speak = useCallback(
    (script: VoiceScript) => {
      if (!("speechSynthesis" in window)) {
        setFailed(true)
        setPlaying(null)
        return
      }
      window.speechSynthesis.cancel() // the audio error and the play() rejection can both land here
      const utterance = new SpeechSynthesisUtterance(script.text[locale])
      const lang = locale === "bg" ? "bg" : "de"
      utterance.lang = lang === "bg" ? "bg-BG" : "de-DE"
      utterance.voice = pickVoice(lang)
      utterance.rate = 0.95
      utterance.onend = () => setPlaying((current) => (current === script.id ? null : current))
      utterance.onerror = () => setPlaying((current) => (current === script.id ? null : current))
      window.speechSynthesis.speak(utterance)
    },
    [locale],
  )

  const toggle = useCallback(
    (script: VoiceScript) => {
      if (playing === script.id) {
        stop()
        return
      }
      stop()
      setFailed(false)
      setPlaying(script.id)
      // No recorded file yet (or it cannot load): read the same text with the device voice.
      startAudio(
        audioRef,
        voiceAudioPath(locale, script.id),
        () => setPlaying((current) => (current === script.id ? null : current)),
        () => speak(script),
      )
    },
    [locale, playing, speak, stop],
  )

  const [intro, ...services] = scripts

  return (
    <div className={embedded ? "flex w-full flex-col gap-4" : "mx-auto flex w-full max-w-3xl flex-col gap-4 p-3 sm:p-4"}>
      {embedded ? null : (
        <header>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--text)]">{t.title}</h1>
          <p className="mt-1 text-sm text-[color:var(--text-muted)]">{t.sub}</p>
        </header>
      )}

      {intro ? (
        <AccentCard className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{intro.title[locale]}</h2>
            <p className="mt-1 text-sm opacity-90">{intro.text[locale]}</p>
          </div>
          <PillButton variant="light" icon={playing === intro.id ? Pause : Play} onClick={() => toggle(intro)} aria-pressed={playing === intro.id}>
            {playing === intro.id ? t.pause : t.play}
          </PillButton>
        </AccentCard>
      ) : null}

      {failed ? <p role="status" className="text-sm text-[color:var(--text-muted)]">{t.unavailable}</p> : null}

      <ul className="grid gap-3 sm:grid-cols-2">
        {services.map((script) => (
          <li key={script.id}>
            <GlassCard hover={false} className="flex h-full flex-col gap-3 p-5">
              <h2 className="text-sm font-semibold text-[color:var(--text)]">{script.title[locale]}</h2>
              <p className="text-sm text-[color:var(--text-muted)]">{script.text[locale]}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                <PillButton variant="accent" icon={playing === script.id ? Pause : Play} onClick={() => toggle(script)} aria-pressed={playing === script.id}>
                  {playing === script.id ? t.pause : t.play}
                </PillButton>
                {script.href ? (
                  <PillButton
                    variant="glass"
                    {...(onOpen
                      ? { onClick: () => { if (!onOpen(script.id)) window.location.assign(`/${locale}${script.href}`) } }
                      : { href: `/${locale}${script.href}` })}
                  >
                    {t.open}
                  </PillButton>
                ) : null}
              </div>
            </GlassCard>
          </li>
        ))}
      </ul>
    </div>
  )
}
