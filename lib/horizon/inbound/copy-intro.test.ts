import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { copyIntro } = await import("./server")

describe("the copy in the person's mailbox", () => {
  it("says to answer in Horizon and where a plain reply goes, in both languages", () => {
    const office = { name: "Jobcenter", email: "jc@example.de" }
    expect(copyIntro("bg", office)).toContain("Отговорете от Horizon")
    expect(copyIntro("de", office)).toContain("direkt an jc@example.de")
  })
})
