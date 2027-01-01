import { describe, expect, it } from "vitest"

import { CHAT_SERVICES, detectServiceIntent, type ChatService } from "./service-intent"

/** Three different wordings per service, Bulgarian and German. */
const REQUESTS: Record<ChatService, string[]> = {
  jobs: ["Търся работа като заварчик в Мюнхен", "намери ми работа", "Ich suche einen Job in Köln"],
  cv: ["Направи ми автобиография", "Трябва ми CV за Германия", "Ich brauche einen Lebenslauf"],
  rights: ["Какво ми се полага?", "Полага ли ми се Wohngeld?", "Was steht mir zu?"],
  kindergeld: ["искам киндергелд", "Как да подам за детски добавки?", "Ich will Kindergeld beantragen"],
  steuer: ["данъчна декларация", "искам връщане на данъци", "Steuererklärung machen"],
  forum: ["отвори форума", "искам да питам във форум", "zeig mir das Forum"],
  voice: ["Какво можеш?", "чуй какво мога", "Was kannst du?"],
  "welcome-desk": ["отвори Welcome Desk", "искам наемане на служители от чужбина", "Mitarbeiter einarbeiten"],
  vollmacht: ["Искам пълномощно за Jobcenter", "направи ми пълномощно", "Ich brauche eine Vollmacht fürs Amt"],
}

describe("detectServiceIntent", () => {
  for (const service of CHAT_SERVICES) {
    it(`opens ${service} for three different requests`, () => {
      for (const message of REQUESTS[service]) expect(detectServiceIntent(message)?.service, message).toBe(service)
    })
  }

  it("takes the job and the town from the request", () => {
    expect(detectServiceIntent("Търся работа като заварчик в Мюнхен")?.search).toEqual({ what: "заварчик", where: "Мюнхен" })
    expect(detectServiceIntent("Suche Arbeit als Elektriker in Hamburg")?.search).toEqual({ what: "Elektriker", where: "Hamburg" })
    expect(detectServiceIntent("търся работа в Германия")?.search).toEqual({ what: "", where: "" })
  })

  it("opens the wordings that the browser check missed, and new ones like them", () => {
    const more: Array<[string, ChatService]> = [
      ["Искам детски надбавки", "kindergeld"], ["детска надбавка за сина ми", "kindergeld"],
      ["пусни гласовия водач", "voice"], ["Starte den Sprachführer", "voice"],
      ["Job als Koch in Berlin", "jobs"], ["Ich brauche einen Job", "jobs"], ["Трябва ми работа", "jobs"], ["искам нова работа в Дортмунд", "jobs"],
    ]
    for (const [message, service] of more) expect(detectServiceIntent(message)?.service, message).toBe(service)
  })

  it("leaves other messages to the chat", () => {
    for (const message of [
      "Здравей",
      "Какво означава това писмо?",
      "Получих писмо от Jobcenter, че не търся работа",
      "Можеш ли да ми помогнеш с наема?",
      "Какво можеш да ми кажеш за Krankenkasse?",
      "Искам работата по банята да се довърши от хазяина",
      "Ich will Arbeitslosengeld nicht zurückzahlen",
      "Ich bin platt von der Reformation",
      "x".repeat(200) + " kindergeld",
    ]) expect(detectServiceIntent(message), message).toBeNull()
  })
})
