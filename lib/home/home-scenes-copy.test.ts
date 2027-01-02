import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { homeScenesCopy } from "@/lib/home/home-scenes-copy"
import { homeTech } from "@/lib/home/home-tech"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { homeDemos } from "@/lib/home/home-demo-copy"
import { buildJobSearchSources } from "@/lib/jobs/search-links"

const root = process.cwd()

describe("home scenes", () => {
  it("has no dashes or exclamation marks in both languages", () => {
    for (const locale of ["bg", "de"] as const) expect(JSON.stringify([homeScenesCopy[locale], homeDemos[locale]])).not.toMatch(/[—–!]/)
  })

  it("promises only what is true: the agent comes soon, RED HEAD checks dates and amounts", () => {
    expect(homeScenesCopy.bg.agent.soon).toBe("Скоро")
    expect(homeScenesCopy.de.agent.soon).toBe("Bald")
    expect(JSON.stringify([homeScenesCopy, homeDemos])).not.toMatch(/без грешк|fehlerfrei|keine Fehler/i)
  })

  it("has a dark and a light picture for every card", () => {
    for (const id of [...Object.keys(homeVoiceCopy.bg.lines), "agent"])
      for (const theme of ["dark", "light"]) expect(existsSync(join(root, `public/brand/home-3d/${id}-${theme}.webp`)), `${id} ${theme}`).toBe(true)
  })

  it("has the recording of the agent's test call", () => {
    expect(existsSync(join(root, "public/audio/guide/agent.mp3"))).toBe(true)
  })

  it("shows the same topics in both languages, and the job example is what the search really opens", () => {
    expect(homeDemos.de.map((demo) => demo.id)).toEqual(homeDemos.bg.map((demo) => demo.id))
    const [link] = buildJobSearchSources({ what: "заварчик", where: "Мюнхен" })
    const rows = homeDemos.bg.find((demo) => demo.id === "jobs")?.rows
    expect(new URL(link!.href).searchParams.get("was")).toBe(rows?.[0]?.[1])
    expect(new URL(link!.href).searchParams.get("wo")).toBe(rows?.[1]?.[1])
  })

  it("shows Fly.io as a name until their written permission for the logo is there", () => {
    expect(homeTech.find((tech) => tech.name === "Fly.io")?.path).toBeUndefined()
    expect(homeTech.find((tech) => tech.name === "GitHub")?.path).toBeTruthy()
  })
})
