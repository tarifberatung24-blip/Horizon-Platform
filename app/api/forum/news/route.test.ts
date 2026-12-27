import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const state: { allowed: boolean; insertError: { code: string } | null; inserted: Record<string, unknown> | null } = {
  allowed: true,
  insertError: null,
  inserted: null,
}
vi.mock("@/lib/rate-limit-durable", () => ({
  checkRateLimitDurable: async () => ({ allowed: state.allowed, remaining: 0, retryAfter: 120 }),
}))
vi.mock("@/lib/journey/db", () => ({
  createJourneyDb: () => ({
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        state.inserted = row
        return { select: () => ({ single: async () => (state.insertError ? { data: null, error: state.insertError } : { data: { id: "11111111-1111-4111-8111-111111111111" }, error: null }) }) }
      },
    }),
  }),
}))

import { POST } from "./route"

const body = { language: "bg", title: "Нова такса", body: "Кратко резюме.", source_name: "BAMF", source_url: "https://www.bamf.de/x" }
const call = (payload: unknown, token: string | null = "secret-token") =>
  POST(new Request("https://example.test/api/forum/news", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}`, "content-type": "application/json" } : { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  }))

describe("POST /api/forum/news", () => {
  beforeEach(() => {
    process.env.FORUM_NEWS_TOKEN = "secret-token"
    state.allowed = true
    state.insertError = null
    state.inserted = null
  })

  it("is disabled until the token is configured", async () => {
    delete process.env.FORUM_NEWS_TOKEN
    expect((await call(body)).status).toBe(404)
  })

  it("answers 401 without a valid token and writes nothing", async () => {
    expect((await call(body, null)).status).toBe(401)
    expect((await call(body, "wrong")).status).toBe(401)
    expect(state.inserted).toBeNull()
  })

  it("creates an official news DRAFT and returns the group id", async () => {
    const res = await call(body)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.id).toBeTruthy()
    expect(json.translation_group_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(state.inserted).toMatchObject({ status: "draft", author_type: "official", official_topic: "news", language: "bg", is_pinned: false })
  })

  it("keeps a supplied translation group", async () => {
    const group = "22222222-2222-4222-8222-222222222222"
    const json = await (await call({ ...body, language: "de", translation_group_id: group })).json()
    expect(json.translation_group_id).toBe(group)
  })

  it("rejects invalid bodies, duplicate language versions and rate-limited calls", async () => {
    expect((await call("not json")).status).toBe(400)
    expect((await call({ ...body, language: "xx" })).status).toBe(400)
    state.insertError = { code: "23505" }
    expect((await call(body)).status).toBe(409)
    state.insertError = null
    state.allowed = false
    const limited = await call(body)
    expect(limited.status).toBe(429)
    expect(limited.headers.get("retry-after")).toBe("120")
  })
})
