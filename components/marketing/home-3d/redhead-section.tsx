"use client"

import { useCallback } from "react"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { useLanguage } from "@/lib/i18n/language-context"
import { MotionButton } from "./motion-button"
import { useScene } from "./use-scene"

/** RED HEAD, HORIZON's own check of dates and amounts, shown instead of explained. */
export function RedheadSection() {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale].redhead
  const start = useCallback(
    async (box: HTMLElement) => {
      const [{ createRedheadScene }, { pageFont }] = await Promise.all([import("./redhead-scene"), import("./stage")])
      return createRedheadScene(box, { ...copy, rightDate: "22.01.2027", wrongDate: "29.01.2027" }, await pageFont())
    },
    [copy],
  )
  const { box, status, running, toggleRunning } = useScene(start)
  return (
    <section aria-labelledby="home-redhead-title" className="h3d-halo relative px-6 py-14 text-center sm:px-10 sm:py-16">
      <h2 id="home-redhead-title" className="font-display text-[clamp(2.8rem,8vw,6rem)] font-bold leading-[0.95] tracking-[-0.05em] text-foreground">RED HEAD</h2>
      <p className="mx-auto mt-5 max-w-3xl text-[clamp(1.35rem,2.9vw,2.1rem)] font-medium leading-tight tracking-[-0.02em] text-balance text-foreground">{copy.say}</p>
      <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-balance text-muted-foreground sm:text-lg">{copy.line}</p>
      {status === "flat" ? (
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-foreground">{copy.scene}</p>
      ) : (
        <div ref={box} role="img" aria-label={copy.scene} className="h3d-scene -mx-6 h-[400px] sm:mx-0 md:h-[clamp(380px,33vw,480px)]" />
      )}
      <p className="mx-auto mt-3 max-w-2xl text-base text-balance text-muted-foreground">{copy.help}</p>
      {status === "flat" ? null : <MotionButton running={running} onClick={toggleRunning} />}
    </section>
  )
}
