import { describe, expect, it } from "vitest"
import { isPendingLetterFresh, PENDING_LETTER_TTL_MS, shouldKeepPendingLetter } from "./pending-letter"

describe("pending letter", () => {
  const file = new File(["%PDF-1.4"], "brief.pdf", { type: "application/pdf" })

  it("is used only while fresh and only with a real file", () => {
    expect(isPendingLetterFresh({ savedAt: 1_000, file }, 1_000 + PENDING_LETTER_TTL_MS)).toBe(true)
    expect(isPendingLetterFresh({ savedAt: 1_000, file }, 1_001 + PENDING_LETTER_TTL_MS)).toBe(false)
    expect(isPendingLetterFresh({ savedAt: 1_000, file: "x" }, 1_000)).toBe(false)
    expect(isPendingLetterFresh(undefined, 1_000)).toBe(false)
  })

  it("is kept after a temporary failure and dropped when the file is refused", () => {
    expect([401, 429, 500, 503].every(shouldKeepPendingLetter)).toBe(true)
    expect([200, 201, 400, 413].some(shouldKeepPendingLetter)).toBe(false)
  })
})
