"use client"

import { useCallback, useState } from "react"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { homeTech } from "@/lib/home/home-tech"
import { useLanguage } from "@/lib/i18n/language-context"
import { MotionButton } from "./motion-button"
import { useScene } from "./use-scene"

async function start(box: HTMLElement, onCentre: (index: number) => void) {
  const [{ createStrip }, { pageFont }] = await Promise.all([import("./strip"), import("./stage")])
  const font = await pageFont()
  return createStrip(box, {
    count: homeTech.length,
    width: 2.3,
    height: 1.62,
    gap: 2.72,
    camera: { y: 0.5, z: 9.4, look: -0.3 },
    // The plate is 3D, the mark stays flat in its own colour (see lib/home/home-tech.ts).
    face(g, index, light) {
      const tech = homeTech[index]!
      if (tech.path) {
        g.save()
        g.translate(304, 82)
        g.scale(9.7, 9.7)
        g.fillStyle = light ? tech.light : tech.dark
        g.fill(new Path2D(tech.path))
        g.restore()
      }
      g.fillStyle = light ? "#111111" : "#ffffff"
      g.textAlign = "center"
      g.font = `600 ${tech.path ? 72 : 120}px ${font}`
      g.fillText(tech.name, 420, tech.path ? 458 : 336)
    },
    onCentre,
  })
}

/** The software HORIZON runs on, as a moving 3D strip. */
export function TechStrip() {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale].tech
  const [centre, setCentre] = useState(0)
  const { box, status, running, toggleRunning } = useScene(useCallback((element: HTMLElement) => start(element, setCentre), []))
  const flat = status === "flat"
  const tech = homeTech[centre]
  return (
    <section aria-labelledby="home-tech-title" className="h3d-halo relative py-14 sm:py-20">
      <h2 id="home-tech-title" className="px-6 text-center font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-foreground">{copy.title}</h2>
      <ul className={flat ? "mx-auto mt-8 flex max-w-4xl flex-wrap justify-center gap-3 px-6" : "sr-only"}>
        {homeTech.map((item) => (
          <li key={item.name} className={flat ? "rounded-2xl border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-5 py-3 text-sm text-muted-foreground" : undefined}>
            <b className="font-semibold text-foreground">{item.name}</b>: {item.role[locale]}
          </li>
        ))}
      </ul>
      {flat ? null : (
        <>
          <div ref={box} aria-hidden="true" className="h3d-scene h3d-strip mt-2 h-[clamp(300px,36vw,460px)]" />
          <p aria-hidden="true" className="mx-auto min-h-14 max-w-xl px-6 text-center text-base text-balance text-muted-foreground">
            {tech ? <><b className="font-semibold text-foreground">{tech.name}</b>: {tech.role[locale]}</> : null}
          </p>
          <MotionButton running={running} onClick={toggleRunning} />
        </>
      )}
      <p className="mt-6 px-6 text-center text-xs text-muted-foreground">{copy.marks}</p>
    </section>
  )
}
