import { describe, expect, it } from "vitest"
import { EMPTY_RIGHTS_ANSWERS, evaluateRights, RIGHTS_RULES_AS_OF, type RightsAnswers } from "./rights"

const run = (patch: Partial<RightsAnswers>) => evaluateRights({ ...EMPTY_RIGHTS_ANSWERS, ...patch })
const find = (items: ReturnType<typeof run>, id: string) => items.find((item) => item.id === id)

describe("evaluateRights", () => {
  it("shows nothing family-related for a single person without children or plans", () => {
    const ids = run({}).map((item) => item.id)
    expect(ids).not.toContain("kindergeld")
    expect(ids).not.toContain("kinderzuschlag")
    expect(ids).not.toContain("elterngeld")
    expect(ids).not.toContain("kfw_home")
  })

  it("pauses Kindergeld for an EU citizen in the first three months without German work (§ 62 Abs. 1a EStG)", () => {
    const item = find(run({ children: 2, arrival: "under_3_months", work: "job_seeking" }), "kindergeld")
    expect(item?.status).toBe("wait")
  })

  it("lets an EU citizen who works in Germany apply for Kindergeld from the start", () => {
    const item = find(run({ children: 1, arrival: "under_3_months", work: "employed" }), "kindergeld")
    expect(item?.status).toBe("may_apply")
  })

  it("asks for the Anmeldung first when the person is not registered", () => {
    const item = find(run({ children: 1, arrival: "not_registered" }), "kindergeld")
    expect(item?.status).toBe("check")
    expect(item?.next.de).toContain("Anmeldung")
  })

  it("never calls an entitlement for a non-EU citizen, only a check", () => {
    const item = find(run({ children: 1, citizenship: "other" }), "kindergeld")
    expect(item?.status).toBe("check")
  })

  it("offers Kinderzuschlag only to a working family with tight income, and waits when Kindergeld waits", () => {
    expect(find(run({ children: 1, income: "ok" }), "kinderzuschlag")).toBeUndefined()
    expect(find(run({ children: 1, income: "tight", work: "none" }), "kinderzuschlag")).toBeUndefined()
    expect(find(run({ children: 1, income: "tight" }), "kinderzuschlag")?.status).toBe("may_apply")
    expect(find(run({ children: 1, income: "tight", arrival: "under_3_months" }), "kinderzuschlag")?.status).toBe("wait")
  })

  it("suggests Wohngeld for tight income with rent, and not while on Bürgergeld", () => {
    expect(find(run({ income: "tight", housing: "rent" }), "wohngeld")?.status).toBe("may_apply")
    expect(find(run({ income: "tight", housing: "rent", work: "benefit" }), "wohngeld")).toBeUndefined()
    expect(find(run({ income: "tight", housing: "none" }), "wohngeld")).toBeUndefined()
  })

  it("keeps an EU job seeker out of Bürgergeld in the first three months and after, if only job search (§ 7 SGB II)", () => {
    expect(find(run({ work: "job_seeking", income: "tight", arrival: "under_3_months" }), "buergergeld")?.status).toBe("wait")
    const later = find(run({ work: "job_seeking", income: "tight", arrival: "over_3_months" }), "buergergeld")
    expect(later?.status).toBe("check")
    expect(later?.why.de).toContain("Arbeitsuche")
  })

  it("shows Elterngeld for a baby or pregnancy and Bildung und Teilhabe for children with tight income", () => {
    expect(find(run({ babyOrExpecting: true, children: 1 }), "elterngeld")?.status).toBe("may_apply")
    expect(find(run({ children: 2, income: "tight" }), "bildung_teilhabe")?.status).toBe("may_apply")
    expect(find(run({ children: 2, income: "ok" }), "bildung_teilhabe")).toBeUndefined()
  })

  it("names the KfW 308 cap by number of children and needs a child and no own home", () => {
    expect(find(run({ planningToBuyHome: true, children: 0 }), "kfw_home")).toBeUndefined()
    expect(find(run({ planningToBuyHome: true, children: 1, housing: "own" }), "kfw_home")).toBeUndefined()
    expect(find(run({ planningToBuyHome: true, children: 1 }), "kfw_home")?.figure?.de).toContain("140.000")
    expect(find(run({ planningToBuyHome: true, children: 2 }), "kfw_home")?.figure?.de).toContain("160.000")
    expect(find(run({ planningToBuyHome: true, children: 3 }), "kfw_home")?.figure?.de).toContain("180.000")
  })

  it("offers StartGeld only for planned or young businesses", () => {
    expect(find(run({ business: "planned" }), "kfw_startgeld")?.status).toBe("may_apply")
    expect(find(run({ business: "under_5" }), "kfw_startgeld")?.status).toBe("may_apply")
    expect(find(run({ business: "over_5" }), "kfw_startgeld")).toBeUndefined()
    expect(find(run({ business: "none" }), "kfw_startgeld")).toBeUndefined()
  })

  it("puts likely items before waiting and checking ones", () => {
    const order = run({ children: 1, income: "tight", arrival: "under_3_months", work: "employed", babyOrExpecting: true })
      .map((item) => item.status)
    const rank = { may_apply: 0, wait: 1, check: 2 } as const
    expect(order).toEqual([...order].sort((a, b) => rank[a] - rank[b]))
  })

  it("gives every item both languages, an official link and no payout promise", () => {
    const items = run({ children: 3, income: "tight", babyOrExpecting: true, planningToBuyHome: true, business: "under_5", arrival: "under_3_months" })
    expect(items.length).toBeGreaterThan(5)
    for (const item of items) {
      for (const text of [item.title, item.why, item.next]) {
        expect(text.bg.length).toBeGreaterThan(5)
        expect(text.de.length).toBeGreaterThan(5)
      }
      expect(item.links.length).toBeGreaterThan(0)
      for (const link of item.links) expect(link.url.startsWith("https://")).toBe(true)
      expect(`${item.why.de} ${item.next.de}`).not.toMatch(/garantiert|bekommst du sicher|Anspruch besteht/i)
    }
    expect(RIGHTS_RULES_AS_OF).toBe("2026-12-24")
  })
})
