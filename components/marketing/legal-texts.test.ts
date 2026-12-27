import { describe, expect, it } from "vitest"
import de from "@/messages/de.json"
import bg from "@/messages/bg.json"

const published = { de: de.legal, bg: bg.legal }
const PROVIDERS = ["Supabase", "Fly.io", "OVH SAS", "Mistral AI SAS", "Brevo GmbH", "Google Ireland Limited", "Functional Software, Inc.", "OpenRouter, Inc.", "Impact.com"]

describe.each(["de", "bg"] as const)("published privacy texts (%s)", (locale) => {
  const { datenschutz, subprocessors } = published[locale]
  const privacy = JSON.stringify(datenschutz)
  const list = JSON.stringify(subprocessors)

  it("has no open fields or draft wording", () => {
    for (const text of [privacy, list]) {
      expect(text).not.toMatch(/BITTE AUSFÜLLEN|Production|Produktionskonfiguration|HORIZON_[A-Z]/)
    }
  })

  it("names only the providers in use, the same on both pages", () => {
    for (const provider of PROVIDERS) {
      expect(privacy).toContain(provider)
      expect(list).toContain(provider)
    }
    for (const text of [privacy, list]) {
      expect(text).not.toMatch(/Groq|Cerebras|OpenAI|Anthropic|Gemini|DeepSeek|NVIDIA|Render/)
    }
  })

  it("numbers its sections in order", () => {
    datenschutz.sections.forEach((section, index) => {
      expect(section.title.startsWith(`${index + 1}. `)).toBe(true)
    })
  })

  it("explains the Gmail connection the way Google asks for", () => {
    expect(privacy).toContain("gmail.send")
    expect(privacy).toContain("Limited Use")
    expect(privacy).toContain("https://developers.google.com/terms/api-services-user-data-policy")
  })
})

it("keeps both languages in step", () => {
  const shape = (legal: typeof de.legal | typeof bg.legal) => ({
    sections: legal.datenschutz.sections.map((section) => section.paragraphs?.length),
    rows: legal.subprocessors.table.rows.map((row) => row.length),
  })
  expect(shape(de.legal)).toEqual(shape(bg.legal))
})

it.each(["de", "bg"] as const)("has an English Gmail summary with the Limited Use statement (%s)", (locale) => {
  const english = JSON.stringify(published[locale].datenschutz.english)
  expect(english).toContain("gmail.send")
  expect(english).toContain("Limited Use")
  expect(english).toContain("https://developers.google.com/terms/api-services-user-data-policy")
  expect(english).not.toMatch(/Groq|Cerebras|OpenAI|Anthropic|Gemini|DeepSeek|NVIDIA|Render/)
})
