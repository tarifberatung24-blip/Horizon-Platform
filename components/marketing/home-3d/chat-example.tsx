"use client"

import Image from "next/image"
import { useState } from "react"
import { homeDemoExample, homeDemos, type HomeDemo } from "@/lib/home/home-demo-copy"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { useLanguage } from "@/lib/i18n/language-context"

/** A photographed page, drawn in CSS: the letterhead is readable, the rest is only suggested. */
function PhotoOfPage({ title }: { title: string }) {
  return (
    <span lang="de" className="h3d-photo mb-2 block w-44 rounded-md bg-white px-3 pb-4 pt-3 text-left text-[0.7rem] font-bold leading-tight text-neutral-900">
      {title}
      {[90, 100, 72, 96, 54].map((width, index) => (
        <span key={index} className="mt-2 block h-1 rounded-full bg-neutral-300" style={{ width: `${width}%` }} />
      ))}
    </span>
  )
}

function DemoPicture({ demo, example }: { demo: HomeDemo; example: string }) {
  return (
    <div className="h3d-demo flex flex-1 flex-col gap-4">
      <p lang="bg" className="h3d-bubble max-w-[85%] self-end rounded-[20px_20px_6px_20px] px-4 py-3 text-base text-white">
        {demo.photo ? <PhotoOfPage title={demo.photo} /> : null}
        {demo.message}
      </p>
      <div className="relative rounded-2xl bg-white px-5 py-5 text-sm leading-6 text-neutral-900 shadow-[0_18px_34px_-18px_rgb(0_0_0/0.6)] ring-1 ring-black/10 sm:text-base">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-3">
          <p lang={demo.titleLang} className="text-lg font-bold leading-tight">{demo.title}</p>
          <Image src={`/brand/home-3d/${demo.icon}-dark.webp`} alt="" width={90} height={80} unoptimized className="-my-2 hidden shrink-0 dark:block" />
          <Image src={`/brand/home-3d/${demo.icon}-light.webp`} alt="" width={90} height={80} unoptimized className="-my-2 shrink-0 dark:hidden" />
        </div>
        {demo.lines ? (
          <div lang="de" className="space-y-2.5 pt-3">
            {demo.lines.map((line) => <p key={line}>{line}</p>)}
          </div>
        ) : null}
        {demo.rows ? (
          <dl lang={demo.titleLang} className="divide-y divide-neutral-200">
            {demo.rows.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                <dt className="text-neutral-600">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <p className="flex items-center gap-3 rounded-2xl border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] p-3 text-sm font-semibold leading-6 text-foreground sm:text-base">
        {demo.checked ? <Image src="/brand/home-3d/redhead.webp" alt="" width={84} height={50} unoptimized className="shrink-0 drop-shadow-lg" /> : null}
        {demo.note}
      </p>
      <p className="mt-auto text-center text-xs text-muted-foreground">{example}</p>
    </div>
  )
}

/** "You write in Bulgarian": each topic shows an example picture of what HORIZON gives back. */
export function ChatExample() {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale].chat
  const demos = homeDemos[locale]
  const [chosen, setChosen] = useState<HomeDemo["id"]>("letters")
  const demo = demos.find((item) => item.id === chosen) ?? demos[0]!
  return (
    <section aria-labelledby="home-chat-title" className="relative px-6 py-14 sm:px-10 sm:py-20 lg:px-16">
      <div className="mx-auto grid max-w-[1180px] items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-16">
        <div aria-live="polite" className="h3d-card flex min-h-[650px] md:min-h-[620px] flex-col p-4 max-md:order-last sm:p-6">
          <DemoPicture key={demo.id} demo={demo} example={homeDemoExample[locale]} />
        </div>
        <div>
          <h2 id="home-chat-title" className="font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-[1.08] tracking-[-0.03em] text-balance text-foreground">{copy.title}</h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">{copy.line}</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {demos.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={item.id === demo.id}
                  onClick={() => setChosen(item.id)}
                  className="min-h-11 rounded-full border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-4 text-sm font-medium text-foreground transition hover:bg-[color:var(--h3d-chip-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)] aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {item.topic}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
