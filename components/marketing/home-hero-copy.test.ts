import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const messages = (locale: "bg" | "de") =>
  JSON.parse(readFileSync(join(process.cwd(), `messages/${locale}.json`), "utf8")).home.hero
const source = readFileSync(join(process.cwd(), "components/marketing/animated-hero.tsx"), "utf8")

describe("home hero", () => {
  it("is the headline, one benefit line and two buttons, with no trial promise", () => {
    expect(source).toContain("<HorizonWordmark")
    expect(messages("bg").headline2).toBe("Едно ясно бъдеще за живота ти в Германия")
    expect(messages("bg").subline).toBe("Писма, работа и помощи, обяснени на твоя език. Започни безплатно.")
    expect(source).not.toMatch(/<ol/)
    expect(source.match(/<p /g)).toHaveLength(1)
    expect(source.match(/<Link/g)).toHaveLength(2)
    expect(source).not.toMatch(/trialBadge/)
    expect(messages("bg").trialBadge).toBeUndefined()
  })

  it("puts the letter upload first and login second, directly under the headline", () => {
    const h1End = source.indexOf("</h1>")
    const letter = source.indexOf('localizedPath("/brief", locale)')
    const login = source.indexOf('localizedPath("/auth/login", locale)')
    expect(letter).toBeGreaterThan(h1End)
    expect(login).toBeGreaterThan(letter)
    expect(messages("bg").letterCta).toBe("Качи писмо")
    expect(messages("de").letterCta).toBe("Brief hochladen")
    expect(messages("bg").loginCta).toBe("Вход")
  })

  it("has the same hero keys in both locales and no dashes or exclamation marks", () => {
    expect(Object.keys(messages("de")).sort()).toEqual(Object.keys(messages("bg")).sort())
    for (const locale of ["bg", "de"] as const) expect(JSON.stringify(messages(locale))).not.toMatch(/[—–!]/)
  })
})

describe("orbit map", () => {
  it("is hidden from the home page until its redesign is approved", () => {
    expect(source).not.toMatch(/Layer0Orbit/)
  })
})

describe("global footer", () => {
  const footer = readFileSync(join(process.cwd(), "components/layout/global-footer.tsx"), "utf8")

  it("stays minimal but keeps the legally required links", () => {
    for (const href of ["/impressum", "/datenschutz", "/agb", "/widerruf"]) expect(footer).toContain(`"${href}"`)
    expect(footer).not.toContain("VZG CONSULT")
  })
})
