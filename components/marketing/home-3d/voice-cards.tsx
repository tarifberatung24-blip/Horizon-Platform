"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Pause, Play } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useVoicePlayer } from "@/components/voice/voice-player"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import type { Locale } from "@/lib/i18n/dictionaries"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { demoCall, demoCallRecorded, liveVoiceScripts, type VoiceScript } from "@/lib/voice/guide-scripts"
import { MotionButton } from "./motion-button"
import type { StripHandle } from "./strip"
import { useScene } from "./use-scene"

type Card = { id: string; title: string; line: string; href: string; open: string; listen: string; script: VoiceScript | null }

const AGENT_SECTION = "home-agent"
const picture = (id: string, light: boolean) => `/brand/home-3d/${id}-${light ? "light" : "dark"}.webp`

function cardsFor(locale: Locale): Card[] {
  const copy = homeVoiceCopy[locale]
  const { agent } = homeScenesCopy[locale]
  const functions = liveVoiceScripts().flatMap((script): Card[] => {
    const line = copy.lines[script.id]
    return script.href && line ? [{ id: script.id, title: script.title[locale], line, href: localizedPath(script.href, locale), open: copy.open, listen: copy.listen, script }] : []
  })
  return [
    ...functions,
    {
      id: demoCall.id,
      title: agent.card,
      line: demoCallRecorded ? demoCall.text[locale] : agent.cardLine,
      href: `#${AGENT_SECTION}`,
      open: agent.soon,
      listen: agent.listen,
      script: demoCallRecorded ? demoCall : null,
    },
  ]
}

/** Where the two buttons stand on a plate, in canvas pixels (840 x 823). */
const BUTTON = { top: 636, height: 124, left: 52, gap: 20, right: 788 }
const splitOf = (card: Card) => (card.script ? (card.script.recordingOnly ? 560 : 440) : BUTTON.left - BUTTON.gap)

function drawCard(g: CanvasRenderingContext2D, card: Card, light: boolean, playing: boolean, pauseLabel: string, font: string) {
  const ink = light ? "#111111" : "#ffffff"
  const fill = light ? "#111111" : "#4a55f5"
  const middle = BUTTON.top + BUTTON.height / 2

  g.fillStyle = ink
  g.textAlign = "center"
  g.textBaseline = "alphabetic"
  g.font = `600 62px ${font}`
  const lines = [""]
  for (const word of card.title.split(" ")) {
    const next = `${lines.at(-1)} ${word}`.trim()
    if (g.measureText(next).width > 740) lines.push(word)
    else lines[lines.length - 1] = next
  }
  lines.forEach((line, index) => g.fillText(line, 420, (lines.length > 1 ? 492 : 530) + index * 74))

  g.textBaseline = "middle"
  const split = splitOf(card)
  if (card.script) {
    g.beginPath()
    g.roundRect(BUTTON.left, BUTTON.top, split - BUTTON.left, BUTTON.height, 62)
    g.fillStyle = playing ? "#ffffff" : fill
    g.fill()
    if (playing) {
      g.lineWidth = 5
      g.strokeStyle = fill
      g.stroke()
    }
    g.fillStyle = playing ? "#111111" : "#ffffff"
    g.font = `600 52px ${font}`
    const label = playing ? pauseLabel : card.listen
    const x = (BUTTON.left + split) / 2 - (g.measureText(label).width + 66) / 2
    g.beginPath()
    if (playing) {
      g.rect(x + 4, middle - 24, 15, 48)
      g.rect(x + 30, middle - 24, 15, 48)
    } else {
      g.moveTo(x + 4, middle - 27)
      g.lineTo(x + 4, middle + 27)
      g.lineTo(x + 47, middle)
    }
    g.fill()
    g.textAlign = "left"
    g.fillText(label, x + 66, middle + 4)
  }

  const left = split + BUTTON.gap
  g.beginPath()
  g.roundRect(left, BUTTON.top, BUTTON.right - left, BUTTON.height, 62)
  g.fillStyle = light ? "rgb(0 0 0 / 0.06)" : "rgb(255 255 255 / 0.12)"
  g.fill()
  g.lineWidth = 4
  g.strokeStyle = light ? "rgb(0 0 0 / 0.3)" : "rgb(190 204 255 / 0.55)"
  g.stroke()
  g.fillStyle = g.strokeStyle = ink
  g.font = `600 50px ${font}`
  g.textAlign = "center"
  const arrow = card.id !== demoCall.id
  g.fillText(card.open, (left + BUTTON.right) / 2 - (arrow ? 26 : 0), middle + 4)
  if (!arrow) return
  const x = (left + BUTTON.right) / 2 - 26 + g.measureText(card.open).width / 2 + 20
  g.lineWidth = 6
  g.lineCap = g.lineJoin = "round"
  g.beginPath()
  g.moveTo(x, middle)
  g.lineTo(x + 34, middle)
  g.moveTo(x + 20, middle - 14)
  g.lineTo(x + 34, middle)
  g.lineTo(x + 20, middle + 14)
  g.stroke()
}

/**
 * The live functions and the coming phone agent as a moving 3D strip: a tap on a card plays its
 * recording, its second button opens the function. The same cards exist as real buttons and links
 * for keyboards and screen readers, and they become a visible grid when the device has no WebGL.
 */
export function VoiceCards() {
  const { locale } = useLanguage()
  const { playing, toggle } = useVoicePlayer()
  const copy = homeVoiceCopy[locale]
  const cards = useMemo(() => cardsFor(locale), [locale])
  const list = useRef<HTMLUListElement>(null)
  const playingRef = useRef(playing)
  const [centre, setCentre] = useState(0)

  const start = useCallback(
    async (box: HTMLElement): Promise<StripHandle> => {
      const [{ createStrip }, { pageFont }] = await Promise.all([import("./strip"), import("./stage")])
      const font = await pageFont()
      return createStrip(box, {
        count: cards.length,
        width: 2.5,
        height: 2.45,
        gap: 2.95,
        camera: { y: 0.3, z: 9.6, look: -0.42 },
        face: (g, index, light) => drawCard(g, cards[index]!, light, playingRef.current === cards[index]!.id, copy.pause, font),
        picture: { src: (index, light) => picture(cards[index]!.id, light), width: 1.2, height: 1.067, y: 0.57 },
        onCentre: setCentre,
        onTap(index, x, y) {
          const card = cards[index]!
          const open = !card.script || (y > 0.72 && x * 840 > splitOf(card) + BUTTON.gap / 2)
          list.current?.querySelector<HTMLElement>(`[data-card="${card.id}"] ${open ? "a" : "button"}`)?.click()
        },
      })
    },
    [cards, copy.pause],
  )
  const { box, scene, status, running, toggleRunning } = useScene(start)

  useEffect(() => {
    playingRef.current = playing
    scene.current?.setPlaying(cards.findIndex((card) => card.id === playing))
  }, [cards, playing, scene])

  const flat = status === "flat"
  return (
    <section aria-labelledby="home-functions-title" className="h3d-halo relative pb-10 pt-14 sm:pt-20">
      <h2 id="home-functions-title" className="px-6 text-center font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-foreground">
        {copy.functionsTitle}
      </h2>
      <div className={flat ? undefined : "relative rounded-3xl has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-[color:var(--ring)]"}>
        <ul
          ref={list}
          className={flat ? "mx-auto mt-8 grid max-w-[1280px] gap-6 px-6 sm:grid-cols-2 sm:px-10 lg:grid-cols-3 lg:px-16" : "sr-only"}
          onFocus={(event) => {
            const id = event.target.closest<HTMLElement>("[data-card]")?.dataset.card
            if (event.target.matches(":focus-visible")) scene.current?.setFocused(cards.findIndex((card) => card.id === id))
          }}
          onBlur={() => scene.current?.setFocused(-1)}
        >
          {cards.map((card) => {
            const active = playing === card.id
            const Icon = active ? Pause : Play
            return (
              <li key={card.id} data-card={card.id} className={flat ? "h3d-card flex flex-col items-center gap-2 px-5 py-6 text-center" : undefined}>
                {flat ? (
                  <>
                    <Image src={picture(card.id, false)} alt="" width={180} height={160} unoptimized className="hidden dark:block" />
                    <Image src={picture(card.id, true)} alt="" width={180} height={160} unoptimized className="dark:hidden" />
                  </>
                ) : null}
                <h3 className="text-lg font-semibold tracking-tight text-foreground">{card.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{card.line}</p>
                <div className="mt-auto flex flex-wrap items-center justify-center gap-3 pt-3">
                  {card.script ? (
                    <button
                      type="button"
                      onClick={() => card.script && toggle(card.script)}
                      aria-pressed={active}
                      aria-label={`${active ? copy.pause : card.listen}: ${card.title}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-4 text-sm font-semibold text-foreground transition hover:bg-[color:var(--h3d-chip-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
                    >
                      <Icon className="size-4" aria-hidden="true" fill="currentColor" />
                      {active ? copy.pause : card.listen}
                    </button>
                  ) : null}
                  <Link href={card.href} prefetch={false} aria-label={`${card.open}: ${card.title}`} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-[color:var(--primary-text)] focus-visible:outline-2 focus-visible:outline-[color:var(--ring)]">
                    {card.open}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
        {flat ? null : <div ref={box} aria-hidden="true" className="h3d-scene h3d-strip mt-2 h-[400px] sm:h-[clamp(400px,40vw,530px)]" />}
      </div>
      {flat ? null : (
        <>
          <p aria-hidden="true" className="mx-auto min-h-14 max-w-xl px-6 text-center text-base text-balance text-muted-foreground">{cards[centre]?.line}</p>
          <MotionButton running={running} onClick={toggleRunning} />
        </>
      )}
    </section>
  )
}
