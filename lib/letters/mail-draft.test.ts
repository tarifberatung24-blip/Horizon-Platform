import { describe, expect, it } from "vitest"
import { safeGoogleReturnPath } from "@/lib/horizon/email/return-path"
import { clearMailDraft, gmailConnectHref, readMailDraft, saveMailDraft } from "./mail-draft"

function memory() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

const draft = { to: "chef@firma.de", subject: "Urlaubsantrag", body: "Text [Zeitraum]", values: { "[Zeitraum]": "4.-8. Januar" } }

describe("mail draft", () => {
  it("comes back after the page was left", () => {
    const storage = memory()
    saveMailDraft("m1", draft, storage)
    expect(readMailDraft("m1", storage)).toEqual(draft)
    expect(readMailDraft("m2", storage)).toBeNull()
  })

  it("is gone once sent and after a week", () => {
    const storage = memory()
    saveMailDraft("m1", draft, storage, 0)
    expect(readMailDraft("m1", storage, 8 * 24 * 60 * 60_000)).toBeNull()
    saveMailDraft("m1", draft, storage)
    clearMailDraft("m1", storage)
    expect(readMailDraft("m1", storage)).toBeNull()
  })

  it("survives unreadable or blocked storage", () => {
    const storage = memory()
    storage.setItem("horizon-mail-draft:m1", "{broken")
    expect(readMailDraft("m1", storage)).toBeNull()
    expect(() => saveMailDraft("m1", draft, null)).not.toThrow()
  })

  it("connects Gmail and returns to the same conversation", () => {
    const href = gmailConnectHref("bg", "041b302d-5463-4bf8-b303-f7f4e90b0b24")
    const returnTo = new URL(href, "https://x.test").searchParams.get("returnTo")
    expect(safeGoogleReturnPath(returnTo)).toBe("/bg/dashboard?case=041b302d-5463-4bf8-b303-f7f4e90b0b24")
  })
})
