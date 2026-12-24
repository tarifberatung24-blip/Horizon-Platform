import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { LanguageProvider } from "@/lib/i18n/language-context"
import { rightsCopy, visibleRightsSteps } from "@/lib/benefits/rights-copy"
import { RightsView } from "./rights-view"

const render = (locale: "bg" | "de") =>
  renderToStaticMarkup(
    <LanguageProvider initialLocale={locale}>
      <RightsView />
    </LanguageProvider>,
  )

describe("RightsView", () => {
  it("opens with the first short question in Bulgarian and in German", () => {
    const bg = render("bg")
    expect(bg).toContain("Какво ми се полага")
    expect(bg).toContain("Въпрос 1 от")
    expect(bg).toContain("ЕС или ЕИП")
    const de = render("de")
    expect(de).toContain("Was steht mir zu")
    expect(de).toContain("Frage 1 von")
    expect(de).toContain("EU oder EWR")
  })

  it("does not show the result or any promise before the questions are answered", () => {
    const html = render("de")
    expect(html).not.toContain("rights-result")
    expect(html).not.toContain("Das kann dir zustehen")
  })
})

describe("rights questions", () => {
  it("has at least two options in both languages for every step", () => {
    for (const locale of ["bg", "de"] as const) {
      for (const step of rightsCopy(locale).steps) {
        expect(step.title.length).toBeGreaterThan(5)
        expect(step.options.length).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it("skips the home-purchase question without children or with an own home", () => {
    const steps = rightsCopy("de").steps
    const ids = (answers: Parameters<typeof visibleRightsSteps>[1]) => visibleRightsSteps(steps, answers).map((s) => s.id)
    expect(ids({ children: 0 })).not.toContain("planningToBuyHome")
    expect(ids({ children: 2, housing: "own" })).not.toContain("planningToBuyHome")
    expect(ids({ children: 2, housing: "rent" })).toContain("planningToBuyHome")
  })
})
