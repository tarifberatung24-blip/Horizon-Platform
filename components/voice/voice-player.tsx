"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { voiceAudioPath, type VoiceScript } from "@/lib/voice/guide-scripts"
import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * One shared voice player for a page: every play button on the page talks to the same audio
 * element, so starting one recording stops the one that is playing. A missing recording (404) or
 * a blocked `play()` falls back to the device voice reading the same text, like `/hoeren`.
 */
type VoicePlayer = {
  playing: string | null
  failed: boolean
  toggle: (script: VoiceScript) => void
  stop: () => void
}

const VoicePlayerContext = createContext<VoicePlayer | null>(null)

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(lang))
  return voices.find((voice) => /female|daria|katja|anna|natural|online/i.test(voice.name)) ?? voices[0] ?? null
}

function startAudio(ref: { current: HTMLAudioElement | null }, src: string, onEnded: () => void, onFallback: () => void) {
  const audio = ref.current ?? new Audio()
  ref.current = audio
  audio.src = src
  audio.onended = onEnded
  audio.onerror = onFallback
  audio.play().catch(onFallback)
}

export function VoicePlayerProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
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
      if (script.recordingOnly || !("speechSynthesis" in window)) {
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
      const done = () => setPlaying((current) => (current === script.id ? null : current))
      utterance.onend = done
      utterance.onerror = done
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
      startAudio(
        audioRef,
        voiceAudioPath(locale, script.id),
        () => setPlaying((current) => (current === script.id ? null : current)),
        () => speak(script),
      )
    },
    [locale, playing, speak, stop],
  )

  const value = useMemo(() => ({ playing, failed, toggle, stop }), [playing, failed, toggle, stop])
  return <VoicePlayerContext.Provider value={value}>{children}</VoicePlayerContext.Provider>
}

export function useVoicePlayer(): VoicePlayer {
  const value = useContext(VoicePlayerContext)
  if (!value) throw new Error("useVoicePlayer must be used inside VoicePlayerProvider")
  return value
}
