"use client"

import { Pause, Play } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-context"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"

/** Stops or starts the movement of one scene. */
export function MotionButton({ running, onClick }: { running: boolean; onClick: () => void }) {
  const { locale } = useLanguage()
  const copy = homeScenesCopy[locale]
  const Icon = running ? Pause : Play
  return (
    <button
      type="button"
      onClick={onClick}
      className="mx-auto mt-2 flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--h3d-edge)] bg-[color:var(--h3d-chip)] px-4 text-sm font-semibold text-foreground transition hover:bg-[color:var(--h3d-chip-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
    >
      <Icon className="size-4" aria-hidden="true" fill="currentColor" />
      {running ? copy.stop : copy.start}
    </button>
  )
}
