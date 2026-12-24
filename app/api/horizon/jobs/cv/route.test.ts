import { beforeEach, describe, expect, it, vi } from "vitest"

import { emptyCv } from "@/lib/jobs/cv"

const m = vi.hoisted(() => ({
  peek: vi.fn(), commit: vi.fn(), polish: vi.fn(),
}))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1", email: "a@b.de" } } }) } }) }))
vi.mock("@/lib/commercial/free-daily-ai", () => ({ DAILY_LIMIT_CODE: "DAILY_AI_LIMIT", peekFreeDailyAiTask: m.peek, commitFreeDailyAiTask: m.commit }))
vi.mock("@/lib/jobs/cv-ai", () => ({ cvAiConfigured: () => true, polishCvWithAi: m.polish }))

import { POST } from "./route"

const call = () => POST(new Request("http://x/api/horizon/jobs/cv", { method: "POST", body: JSON.stringify({ cv: emptyCv(), consent: true }) }))

describe("POST /api/horizon/jobs/cv free daily limit", () => {
  beforeEach(() => { m.peek.mockReset(); m.commit.mockReset(); m.polish.mockReset() })

  it("refuses with DAILY_AI_LIMIT and never calls the AI when the day's task is used", async () => {
    m.peek.mockResolvedValue({ allowed: false, retryAfter: 600, limit: 1 })
    const res = await call()
    expect(res.status).toBe(429)
    expect((await res.json()).code).toBe("DAILY_AI_LIMIT")
    expect(m.polish).not.toHaveBeenCalled()
    expect(m.commit).not.toHaveBeenCalled()
  })
  it("counts the task only after a good answer", async () => {
    m.peek.mockResolvedValue({ allowed: true })
    m.polish.mockResolvedValue(emptyCv())
    expect((await call()).status).toBe(200)
    expect(m.commit).toHaveBeenCalledWith(expect.objectContaining({ id: "u1" }), "cv")
  })
  it("does not count a failed AI call", async () => {
    m.peek.mockResolvedValue({ allowed: true })
    m.polish.mockResolvedValue(null)
    expect((await call()).status).toBe(502)
    expect(m.commit).not.toHaveBeenCalled()
  })
})
