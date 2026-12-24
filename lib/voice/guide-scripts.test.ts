import { describe, expect, it } from "vitest"
import { serviceCatalog } from "@/lib/navigation/service-catalog"
import { liveVoiceScripts, voiceAudioPath, voiceScripts } from "./guide-scripts"

describe("voice guide scripts", () => {
  it("has a short text in both languages for every script", () => {
    for (const script of voiceScripts) {
      for (const locale of ["bg", "de"] as const) {
        const words = script.text[locale].trim().split(/\s+/).length
        expect(words, `${script.id} ${locale}`).toBeGreaterThan(10)
        expect(words, `${script.id} ${locale}`).toBeLessThanOrEqual(60)
        expect(script.title[locale].trim()).not.toBe("")
      }
    }
  })

  it("points only at routes that exist in the service catalog", () => {
    const hrefs = new Set(serviceCatalog.map((entry) => entry.href))
    for (const script of liveVoiceScripts()) {
      if (script.href) expect(hrefs.has(script.href), script.id).toBe(true)
    }
  })

  it("starts with the intro and uses unique ids", () => {
    expect(voiceScripts[0]?.id).toBe("overview")
    expect(new Set(voiceScripts.map((script) => script.id)).size).toBe(voiceScripts.length)
  })

  it("builds the recorded file path per language", () => {
    expect(voiceAudioPath("bg", "guide")).toBe("/audio/guide/bg/guide.mp3")
  })
})
