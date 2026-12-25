import { beforeEach, describe, expect, it, vi } from "vitest"

const rate = vi.hoisted(() => vi.fn())
const bucket = vi.hoisted(() => ({ row: null as { hits: number; window_start: string } | null }))
vi.mock("@/lib/rate-limit-durable", () => ({ checkRateLimitDurable: rate }))
vi.mock("@/lib/office/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: bucket.row, error: null }) }) }) }) }),
}))

import { commitFreeDailyAiTask, freeDailyAiLimit, peekFreeDailyAiTask } from "./free-daily-ai"

describe("free daily AI allowance", () => {
  beforeEach(() => { rate.mockReset(); rate.mockResolvedValue({ allowed: true }); bucket.row = null; delete process.env.ADMIN_EMAILS; delete process.env.EDITOR_ADMIN_EMAILS })

  it("defaults to one task and ignores invalid overrides", () => {
    expect(freeDailyAiLimit({})).toBe(1)
    expect(freeDailyAiLimit({ HORIZON_FREE_AI_TASKS_PER_DAY: "0" })).toBe(1)
    expect(freeDailyAiLimit({ HORIZON_FREE_AI_TASKS_PER_DAY: "3" })).toBe(3)
  })
  it("a peek costs nothing and allows a user with no use yet", async () => {
    expect(await peekFreeDailyAiTask({ id: "u1" }, "letter-explain")).toEqual({ allowed: true })
    expect(rate).not.toHaveBeenCalled()
  })
  it("refuses once the day's task is used and says when it renews", async () => {
    bucket.row = { hits: 1, window_start: new Date(Date.now() - 3_600_000).toISOString() }
    const d = await peekFreeDailyAiTask({ id: "u1" }, "letter-explain")
    expect(d.allowed).toBe(false)
    if (!d.allowed) { expect(d.limit).toBe(1); expect(d.retryAfter).toBeGreaterThan(80_000); expect(d.retryAfter).toBeLessThanOrEqual(82_800) }
  })
  it("allows again after the 24 h window", async () => {
    bucket.row = { hits: 1, window_start: new Date(Date.now() - 25 * 3_600_000).toISOString() }
    expect(await peekFreeDailyAiTask({ id: "u1" }, "letter-write")).toEqual({ allowed: true })
  })
  it("allows corrections of a letter that is not sent yet, up to the draft cap", async () => {
    bucket.row = { hits: 1, window_start: new Date().toISOString() }
    expect((await peekFreeDailyAiTask({ id: "u1" }, "letter-write")).allowed).toBe(true)
    expect((await peekFreeDailyAiTask({ id: "u1" }, "letter-send")).allowed).toBe(false)
    bucket.row = { hits: 5, window_start: new Date().toISOString() }
    expect((await peekFreeDailyAiTask({ id: "u1" }, "letter-write")).allowed).toBe(false)
  })
  it("commit counts one task under a per-kind key", async () => {
    await commitFreeDailyAiTask({ id: "u1" }, "letter-write")
    expect(rate).toHaveBeenCalledWith("ai-task:letter-write:user:u1", { limit: 5, windowMs: 86_400_000 })
  })
  it("exempts admins on peek and commit", async () => {
    process.env.ADMIN_EMAILS = "boss@example.com"
    bucket.row = { hits: 5, window_start: new Date().toISOString() }
    expect(await peekFreeDailyAiTask({ id: "u2", email: "Boss@Example.com" }, "letter-explain")).toEqual({ allowed: true })
    await commitFreeDailyAiTask({ id: "u2", email: "boss@example.com" }, "letter-explain")
    expect(rate).not.toHaveBeenCalled()
  })
})
