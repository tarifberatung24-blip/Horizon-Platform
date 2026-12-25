import { describe, expect, it } from "vitest"
import { detectAssistantIntent } from "@/lib/chat/assistant-intent"

describe("detectAssistantIntent", () => {
  it("finds Kindergeld and tax requests in both languages", () => {
    expect(detectAssistantIntent("Искам да кандидатствам за Kindergeld")).toBe("kindergeld")
    expect(detectAssistantIntent("Как да получа киндергелд?")).toBe("kindergeld")
    expect(detectAssistantIntent("Wie beantrage ich Kindergeld")).toBe("kindergeld")
    expect(detectAssistantIntent("Помогни ми с данъчната декларация")).toBe("steuer")
    expect(detectAssistantIntent("Steuererklärung machen")).toBe("steuer")
  })

  it("leaves other messages and long pasted text alone", () => {
    expect(detectAssistantIntent("Какво означава това писмо?")).toBeNull()
    expect(detectAssistantIntent("")).toBeNull()
    expect(detectAssistantIntent(`Kindergeld ${"x".repeat(200)}`)).toBeNull()
  })
})
