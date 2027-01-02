import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { homeTech } from "@/lib/home/home-tech"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { demoCallRecorded } from "@/lib/voice/guide-scripts"

const root = process.cwd()

describe("home scenes", () => {
  it("has no dashes or exclamation marks in both languages", () => {
    for (const locale of ["bg", "de"] as const) expect(JSON.stringify(homeScenesCopy[locale])).not.toMatch(/[—–!]/)
  })

  it("promises only what is true: the agent comes soon, RED HEAD checks dates and amounts", () => {
    expect(homeScenesCopy.bg.agent.cardLine).toContain("Скоро")
    expect(homeScenesCopy.de.agent.cardLine).toContain("Bald")
    expect(JSON.stringify(homeScenesCopy)).not.toMatch(/без грешк|fehlerfrei|keine Fehler/i)
  })

  it("has a dark and a light picture for every card", () => {
    for (const id of [...Object.keys(homeVoiceCopy.bg.lines), "agent"])
      for (const theme of ["dark", "light"]) expect(existsSync(join(root, `public/brand/home-3d/${id}-${theme}.webp`)), `${id} ${theme}`).toBe(true)
  })

  it("offers the test call only when its recording is in the repository", () => {
    expect(existsSync(join(root, "public/audio/guide/agent.mp3"))).toBe(demoCallRecorded)
  })

  it("shows Fly.io as a name until their written permission for the logo is there", () => {
    expect(homeTech.find((tech) => tech.name === "Fly.io")?.path).toBeUndefined()
    expect(homeTech.find((tech) => tech.name === "GitHub")?.path).toBeTruthy()
  })
})
