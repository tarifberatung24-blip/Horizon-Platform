import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ userId: "u1" as string | null, owned: true, open: true, live: "not_yet" as unknown }))
vi.mock("@/lib/horizon/case", () => ({ createCaseEngine: async () => ({ userId: state.userId, repository: state.userId ? { getMine: async () => ({ data: state.owned ? {} : null }) } : null }) }))
vi.mock("@/lib/horizon/phone/service", () => ({ isOpenCall: async () => state.open }))
vi.mock("@/lib/horizon/phone/agent-client", () => ({ readPhoneLive: vi.fn(async () => state.live) }))

import { readPhoneLive } from "@/lib/horizon/phone/agent-client"
import { GET } from "./route"

const id = "11111111-1111-4111-8111-111111111111"
const get = (query = "") => GET(new Request(`https://x.test/live${query}`), { params: Promise.resolve({ id, callId: id }) })

beforeEach(() => {
  Object.assign(state, { userId: "u1", owned: true, open: true, live: "not_yet" })
  vi.mocked(readPhoneLive).mockClear()
})

describe("listening to a running call", () => {
  it("is only for the signed-in owner of a call that runs", async () => {
    state.userId = null
    expect((await get()).status).toBe(401)
    Object.assign(state, { userId: "u1", owned: false })
    expect((await get()).status).toBe(404)
    Object.assign(state, { owned: true, open: false })
    expect((await get()).status).toBe(404)
    expect(readPhoneLive).not.toHaveBeenCalled()
  })

  it("gives nothing before the office agreed, or after a no", async () => {
    expect((await get()).status).toBe(202)
    state.live = "refused"
    expect((await get()).status).toBe(403)
    expect((await get("?from=abc")).status).toBe(400)
  })

  it("passes the sound on without keeping it", async () => {
    state.live = { sound: new Uint8Array([1, 2]), next: "7" }
    const answer = await get("?from=3")
    expect(readPhoneLive).toHaveBeenCalledWith(id, 3)
    expect([answer.status, answer.headers.get("X-Next-Frame"), answer.headers.get("Cache-Control")]).toEqual([200, "7", "private, no-store"])
  })
})
