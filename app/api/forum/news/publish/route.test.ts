import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const state: { allowed: boolean; rows: unknown[]; filters: Array<[string, unknown]> } = { allowed: true, rows: [{ id: "x" }], filters: [] }
vi.mock("@/lib/rate-limit-durable", () => ({
  checkRateLimitDurable: async () => ({ allowed: state.allowed, remaining: 0, retryAfter: 30 }),
}))
vi.mock("@/lib/journey/db", () => ({
  createJourneyDb: () => ({
    from: () => {
      const b: Record<string, unknown> = {}
      b.update = () => b
      b.eq = (k: string, v: unknown) => { state.filters.push([k, v]); return b }
      b.is = (k: string, v: unknown) => { state.filters.push([k, v]); return b }
      b.select = async () => ({ data: state.rows, error: null })
      return b
    },
  }),
}))

import { POST } from "./route"

const id = "11111111-1111-4111-8111-111111111111"
const call = (payload: unknown, token: string | null = "secret-token") =>
  POST(new Request("https://example.test/api/forum/news/publish", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(payload),
  }))

describe("POST /api/forum/news/publish", () => {
  beforeEach(() => {
    process.env.FORUM_NEWS_TOKEN = "secret-token"
    state.allowed = true
    state.rows = [{ id }]
    state.filters = []
  })

  it("is off without a token setting and 401 for a wrong token", async () => {
    expect((await call({ id }, "wrong")).status).toBe(401)
    delete process.env.FORUM_NEWS_TOKEN
    expect((await call({ id })).status).toBe(404)
  })

  it("only releases API-created news drafts", async () => {
    const res = await call({ id })
    expect(res.status).toBe(200)
    expect(state.filters).toEqual(expect.arrayContaining([["status", "draft"], ["author_type", "official"], ["official_topic", "news"], ["author_id", null], ["id", id]]))
  })

  it("answers 404 when nothing matched, 400 for a bad id, 429 when limited", async () => {
    state.rows = []
    expect((await call({ id })).status).toBe(404)
    expect((await call({ id: "nope" })).status).toBe(400)
    state.allowed = false
    expect((await call({ id })).status).toBe(429)
  })
})
