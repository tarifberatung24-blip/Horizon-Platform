import { describe, expect, it } from "vitest"
import { conversationContext, detectLetterTurn } from "./email-intent"
import type { ChatItem } from "./state"

const LETTER =
  "Jobcenter Musterstadt, Aktenzeichen 123/26. Sehr geehrte Frau Muster, bitte reichen Sie bis zum 15.01.2027 Ihre Kontoauszüge der letzten drei Monate ein. Mit freundlichen Grüßen, Jobcenter Musterstadt"

describe("detectLetterTurn", () => {
  it.each([
    ["Подготви имейл до test@example.com, че ще закъснея с документите, и ми покажи текста и получателя", "test@example.com"],
    ["Напиши писмо до хазяина, че парното не работи от три дни", null],
    ["Искам да изпратя отговор на Jobcenter, че ще пратя документите в петък", null],
    ["Можеш ли да напишеш имейл до Familienkasse за моя Kindergeld номер", null],
    ["Schreib eine E-Mail an info@example.de, dass ich den Termin morgen absagen muss", "info@example.de"],
    ["Napishi imeil do test@example.com che shte zakysneya utre sutrinta", "test@example.com"],
  ])("writes an e-mail: %s", (message, to) => {
    expect(detectLetterTurn(message)).toEqual({ kind: "email", to, complete: true })
  })

  it.each([
    "Какви срокове имам в момента?",
    "Мога ли да прекратя договора си?",
    "Получих писмо от Jobcenter, какво да правя?",
    "Изпратиха ми писмо от Finanzamt",
    "Обясни ми какво пише в писмото",
    "Напиши ми какво значи писмото от Finanzamt",
    "Трябва ли да изпратя отговор на писмото?",
    "Получих имейл от info@example.de, измама ли е?",
    "Welche Fristen habe ich gerade?",
    "Kann ich meinen Vertrag kündigen?",
    "Ich habe einen Brief vom Jobcenter bekommen und weiß nicht, was ich damit machen soll. Es geht wohl um meine Miete und die Nebenkosten für das ganze letzte Jahr.",
  ])("leaves a question to the chat: %s", (message) => {
    expect(detectLetterTurn(message)).toBeNull()
  })

  it("asks for the content when only the recipient is known", () => {
    expect(detectLetterTurn("Подготви имейл до test@example.com")).toEqual({ kind: "email", to: "test@example.com", complete: false })
    expect(detectLetterTurn("Изпрати го до test@example.com", { hasContext: true })).toEqual({ kind: "email", to: "test@example.com", complete: true })
    expect(detectLetterTurn("test@example.com", { hasContext: true })).toMatchObject({ kind: "email", to: "test@example.com" })
    expect(detectLetterTurn("test@example.com")).toBeNull()
  })

  it("reads a typed letter like an uploaded one", () => {
    expect(detectLetterTurn(LETTER)).toEqual({ kind: "letter", to: null })
    expect(detectLetterTurn(`Обясни ми това писмо и подготви отговор до test@example.com: ${LETTER}`)).toEqual({ kind: "letter", to: "test@example.com" })
    expect(detectLetterTurn(`Получих това писмо: ${LETTER} Какво искат от мен?`)).toEqual({ kind: "letter", to: null })
  })

  it("answers a typed letter with the person's own wish", () => {
    expect(detectLetterTurn(`Напиши отговор до test@example.com, че ще пратя всичко в петък. ${LETTER}`)).toEqual({ kind: "email", to: "test@example.com", complete: true })
  })
})

describe("conversationContext", () => {
  it("uses the newest letter or draft", () => {
    const items: ChatItem[] = [
      { id: "1", kind: "email", phase: "ready", to: null, failure: null, letter: { german: "Hallo Alt", bulgarian: "", subject: "" } },
      { id: "2", kind: "email", phase: "ready", to: null, failure: null, letter: { german: "Hallo Neu", bulgarian: "", subject: "" } },
      { id: "3", kind: "user", text: "изпрати го" },
    ]
    expect(conversationContext(items)).toContain("Hallo Neu")
    expect(conversationContext([])).toBeNull()
  })

  it("keeps the details the person gave after HORIZON asked for them", () => {
    const items: ChatItem[] = [
      { id: "1", kind: "user", text: "Искам да прекратя договора си с Vodafone" },
      { id: "2", kind: "assistant", text: "За да напиша имейла, ми трябват:\n1. Клиентски номер\n2. От коя дата" },
      { id: "3", kind: "user", text: "Номерът е 123456, от 1 март" },
      { id: "4", kind: "assistant", text: "Имам всичко. Напишете: Напиши имейла" },
    ]
    const context = conversationContext(items)
    expect(context).toContain("Vodafone")
    expect(context).toContain("123456")
    expect(detectLetterTurn("Напиши имейла", { hasContext: Boolean(context) })).toEqual({ kind: "email", to: null, complete: true })
  })
})

describe("time off asked for in the chat", () => {
  it.each([
    "Искам отпуск от 4 до 8 януари",
    "искам да си взема отпуска за новата година от 4.01 до 8.01",
    "Трябва ми отпуск на 4 и 5 януари, кажи на фирмата",
    "молба за отпуск от 04.01.2027 до 08.01.2027",
    "Ich möchte vom 4. bis 8. Januar Urlaub nehmen",
  ])("writes the e-mail for %s", (message) => {
    expect(detectLetterTurn(message)).toMatchObject({ kind: "email", complete: true })
  })

  it.each([
    "Колко отпуск ми се полага за годината?",
    "Имам ли право на отпуск в пробния период",
    "Искам да знам колко дни отпуск имам",
    "Искам работа с повече отпуск",
  ])("leaves the question %s to the chat", (message) => {
    expect(detectLetterTurn(message)).toBeNull()
  })
})
