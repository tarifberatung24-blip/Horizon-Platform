import { beforeEach, describe, expect, it, vi } from "vitest"

const rate = vi.hoisted(() => vi.fn())
vi.mock("@/lib/rate-limit-durable", () => ({ checkRateLimitDurable: rate }))

import { consumeFreeDailyAiTask, freeDailyAiLimit } from "./free-daily-ai"

describe("free daily AI allowance", () => {
  beforeEach(() => { rate.mockReset(); delete process.env.ADMIN_EMAILS; delete process.env.EDITOR_ADMIN_EMAILS })

  it("defaults to one task and ignores invalid overrides", () => {
    expect(freeDailyAiLimit({})).toBe(1)
    expect(freeDailyAiLimit({ HORIZON_FREE_AI_TASKS_PER_DAY: "0" })).toBe(1)
    expect(freeDailyAiLimit({ HORIZON_FREE_AI_TASKS_PER_DAY: "3" })).toBe(3)
  })
  it("allows while the counter allows, and reports when it renews", async () => {
    rate.mockResolvedValueOnce({ allowed: true, remaining: 0, retryAfter: 0 })
    expect(await consumeFreeDailyAiTask({ id: "u1" })).toEqual({ allowed: true })
    rate.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfter: 600 })
    expect(await consumeFreeDailyAiTask({ id: "u1" })).toEqual({ allowed: false, retryAfter: 600, limit: 1 })
    expect(rate.mock.calls[0][1]).toEqual({ limit: 1, windowMs: 86_400_000 })
  })
  it("exempts admins without touching the counter", async () => {
    process.env.ADMIN_EMAILS = "boss@example.com"
    expect(await consumeFreeDailyAiTask({ id: "u2", email: "Boss@Example.com" })).toEqual({ allowed: true })
    expect(rate).not.toHaveBeenCalled()
  })
})
