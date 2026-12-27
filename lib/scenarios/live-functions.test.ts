import { describe, expect, it } from "vitest"
import { evaluateRights, type RightsAnswers } from "@/lib/benefits/rights"
import { cvSchema, cvToText, emptyCv, emptyJob, isCvReady, type CvData } from "@/lib/jobs/cv"
import { profileFromCv, profileSchema } from "@/lib/jobs/profile"
import { buildJobSearchSources } from "@/lib/jobs/search-links"
import { detectFormKind, parseFormText } from "@/lib/horizon/forms/form-fields"

/**
 * Three invented people per function, run through the real logic (no AI, no database).
 * These prove the rules and the text built from them, not the screens or live data.
 */
const base: RightsAnswers = { citizenship: "eu", arrival: "over_3_months", work: "employed", children: 0, babyOrExpecting: false, income: "ok", housing: "rent", planningToBuyHome: false, business: "none" }
const ids = (a: Partial<RightsAnswers>) => evaluateRights({ ...base, ...a }).map((i) => `${i.id}:${i.status}`)

describe("benefits check, three invented people", () => {
  it("family of four, tight income, rent: Kindergeld first, Wohngeld and Kinderzuschlag offered", () => {
    const r = ids({ children: 2, income: "tight" })
    expect(r[0]).toBe("kindergeld:may_apply")
    expect(r.some((x) => x.startsWith("wohngeld"))).toBe(true)
    expect(r.some((x) => x.startsWith("kinderzuschlag"))).toBe(true)
  })
  it("just arrived, not registered, no children: nothing is promised as 'may apply'", () => {
    const items = evaluateRights({ ...base, arrival: "not_registered", work: "none" })
    expect(items.every((i) => i.status !== "may_apply" || i.id === "kleinunternehmer")).toBe(true)
    for (const i of items) expect(i.why.bg.length && i.why.de.length && i.next.bg.length && i.next.de.length).toBeTruthy()
  })
  it("expecting a baby, planned business, wants to buy: Elterngeld and business cards appear", () => {
    const r = ids({ babyOrExpecting: true, children: 1, planningToBuyHome: true, housing: "none", business: "planned" })
    expect(r.some((x) => x.startsWith("elterngeld"))).toBe(true)
    expect(r.some((x) => x.startsWith("kfw_startgeld"))).toBe(true)
  })
})

const person = (over: Partial<CvData>): CvData => ({ ...emptyCv(), ...over })

describe("CV builder, three invented people", () => {
  const welder = person({
    name: "Иван Петров", city: "Dortmund", phone: "+49 170 0000001", email: "ivan@example.test", goal: "Schweißer",
    jobs: [{ employer: "Stahlbau GmbH", place: "Plovdiv", role: "Schweißer", from: "2016", to: "2022", tasks: "MAG-Schweißen\nLesen von Zeichnungen" }],
    languages: [{ language: "Deutsch", level: "B1" }, { language: "Bulgarisch", level: "native" }], licence: "B",
  })
  const nurse = person({ name: "Мария Георгиева", city: "Köln", email: "maria@example.test", jobs: [{ employer: "Klinik", place: "Sofia", role: "Pflegekraft", from: "2018", to: "", tasks: "" }], schools: [{ school: "Медицински колеж", degree: "Pflegefachfrau", year: "2017" }] })
  const empty = person({ name: "Георги" })

  it("builds clean German text with all parts", () => {
    const t = cvToText(welder)
    expect(t).toContain("BERUFSERFAHRUNG")
    expect(t).toContain("2016 – 2022 | Schweißer, Stahlbau GmbH | Plovdiv")
    expect(t).toContain("- MAG-Schweißen")
    expect(t).toContain("Bulgarisch: Muttersprache")
    expect(t).toContain("FÜHRERSCHEIN")
  })
  it("open-ended job says 'heute' and empty parts are left out", () => {
    const t = cvToText(nurse)
    expect(t).toContain("2018 – heute")
    expect(t).toContain("2017 | Pflegefachfrau, Meditsinski College")
    expect(t).not.toContain("SPRACHEN")
    expect(t).not.toContain("FÜHRERSCHEIN")
  })
  it("only a name is not ready; schema accepts all three; profile needs occupation and contact", () => {
    expect(isCvReady(empty)).toBe(false)
    expect(isCvReady(welder) && isCvReady(nurse)).toBe(true)
    for (const p of [welder, nurse, empty]) expect(cvSchema.safeParse(p).success).toBe(true)
    expect(profileFromCv(empty)).toBeNull()
    const prof = profileFromCv(welder)
    expect(prof && profileSchema.safeParse(prof).success).toBe(true)
    const noContact = profileFromCv(person({ name: "X", goal: "Fahrer" }))
    expect(noContact).toBeNull()
    expect(profileFromCv(nurse)?.occupation).toBe("Pflegekraft")
  })
})

describe("job search links, three invented searches", () => {
  const href = (what: string, where: string) => new URL(buildJobSearchSources({ what, where })[0].href)
  it("welder in Dortmund", () => {
    const u = href("Schweißer", "Dortmund")
    expect(u.hostname).toBe("www.arbeitsagentur.de")
    expect(u.searchParams.get("was")).toBe("Schweißer")
    expect(u.searchParams.get("wo")).toBe("Dortmund")
  })
  it("only a place, odd spacing and control characters", () => {
    const u = href("", "  Köln \n\t ")
    expect(u.searchParams.get("wo")).toBe("Köln")
    expect(u.searchParams.has("was")).toBe(false)
  })
  it("hostile input stays one harmless parameter", () => {
    const u = href("x&evil=1#frag", "a b")
    expect(u.searchParams.get("evil")).toBeNull()
    expect(u.hostname).toBe("www.arbeitsagentur.de")
  })
})

describe("Kindergeld and tax readers, three invented documents each", () => {
  it("birth certificates in three wordings", () => {
    const docs = [
      "Geburtsurkunde Nr. 123/2024 Vorname: Mia Nachname: Petrova Geburtsdatum 03.05.2024 Geburtsort Berlin",
      "Удостоверение за раждане Име: Борис Фамилия: Иванов роден на 12.01.2023 в София",
      "Geburtenregister Auszug Kind: Lea Schmidt geboren am 30.09.2022 in Hamburg",
    ]
    for (const d of docs) expect(detectFormKind(d)).toBe("kindergeld")
    const out = docs.map((d) => parseFormText("kindergeld", d, new Date("2026-12-25")))
    expect(out[0]).toEqual({ childBirthDate: "2024-05-03", childName: "Mia Petrova" })
    expect(out[1]).toEqual({ childBirthDate: "2023-01-12", childName: "Борис Иванов" })
    // A register extract that labels the child "Kind:".
    expect(out[2]).toEqual({ childBirthDate: "2022-09-30", childName: "Lea Schmidt" })
    // The word "Kind" in a Kindergeld letter is not a name label.
    expect(parseFormText("kindergeld", "Geburtsurkunde Kindergeld Antrag Kind geboren am 01.02.2023", new Date("2026-12-25"))).toEqual({ childBirthDate: "2023-02-01" })
  })
  it("wage tax statements with different layouts", () => {
    const docs = [
      "Lohnsteuerbescheinigung 2025 Bruttoarbeitslohn 31.200,00 Einbehaltene Lohnsteuer 3.100,00",
      "Ausdruck Lohnsteuerbescheinigung für 2024 3. Bruttoarbeitslohn einschl. Sachbezüge 45.123,45 4. Einbehaltene Lohnsteuer 6.012,00",
      "Lohnsteuerbescheinigung 2023 Bruttoarbeitslohn 9.800,50 Einbehaltene Lohnsteuer 0,00",
    ]
    const now = new Date("2026-12-25")
    const out = docs.map((d) => parseFormText("steuer", d, now))
    for (const d of docs) expect(detectFormKind(d)).toBe("steuer")
    expect(out[0]).toMatchObject({ taxYear: "2025", grossWage: "31200.00" })
    expect(out[1]).toMatchObject({ taxYear: "2024", grossWage: "45123.45", wageTax: "6012.00" })
    expect(out[2]).toMatchObject({ taxYear: "2023", grossWage: "9800.50" })
  })
})

describe("Bulgarian words in the German CV and job search", () => {
  it("language names and places typed in Bulgarian come out in German", () => {
    const cv = person({ name: "Елена Пробна", city: "Хамбург", jobs: [{ employer: "Пример ООД", place: "Берлин", role: "Продавач", from: "2019", to: "", tasks: "" }], languages: [{ language: "немски", level: "A2" }, { language: "Български", level: "native" }] })
    const t = cvToText(cv)
    expect(t).toContain("Hamburg")
    expect(t).toContain("| Berlin")
    expect(t).toContain("Deutsch: A2")
    expect(t).toContain("Bulgarisch: Muttersprache")
    expect(t).not.toContain("немски")
  })
  it("job search translates common Bulgarian words and leaves unknown ones as typed", () => {
    const u = new URL(buildJobSearchSources({ what: "болногледачка", where: "Хамбург" })[0].href)
    expect(u.searchParams.get("was")).toBe("Pflegekraft")
    expect(u.searchParams.get("wo")).toBe("Hamburg")
    const v = new URL(buildJobSearchSources({ what: "дизайнер на сгради", where: "Bremen" })[0].href)
    expect(v.searchParams.get("was")).toBe("дизайнер на сгради")
  })
})

describe("CV for a German reader (Muse retest 2026-12-25)", () => {
  const person = (name: string, city: string, employer: string, school: string, language: string, role: string) => ({
    ...emptyCv(), name, city, goal: "", licence: "",
    jobs: [{ ...emptyJob(), role, employer, place: city, from: "2019", to: "2025", tasks: "" }],
    schools: [{ school, degree: role, year: "2018" }],
    languages: [{ language, level: "native" }],
  })

  it.each([
    ["Георги Тестов", "Пловдив, България", "Пример Метал ЕООД", "Професионална гимназия по механотехника", "български", "заварчик", ["Georgi Testov", "Plovdiv, Bulgarien", "Beispiel Metall EOOD", "Berufliches Gymnasium für Mechanotechnik", "Bulgarisch", "Schweißer"]],
    ["Стоян Примеров", "София", "Пример Дърво ООД", "Професионална гимназия по дървообработване", "Български език", "дърводелец", ["Stoyan Primerov", "Sofia", "Beispiel Holz OOD", "Bulgarisch", "Tischler"]],
    ["Петър Пробен", "Варна", "Пример Транспорт ЕООД", "Професионална гимназия по транспорт", "румънски", "шофьор", ["Petar Proben", "Varna", "Beispiel Transport EOOD", "Rumänisch", "Fahrer"]],
  ])("writes %s without any Cyrillic", (name, city, employer, school, language, role, expected) => {
    const text = cvToText(person(name, city, employer, school, language, role))
    expect(/[\u0400-\u04FF]/.test(text)).toBe(false)
    for (const part of expected) expect(text).toContain(part)
  })
})
