import { beforeEach, expect, it, vi } from "vitest"

const createCaseEngine = vi.fn()
const playRecording = vi.fn()
const checkRateLimit = vi.fn()
vi.mock("@/lib/horizon/case", () => ({ createCaseEngine: () => createCaseEngine() }))
vi.mock("@/lib/horizon/phone/agent-client", () => ({ PHONE_SOUNDS: ["original", "retold"] }))
vi.mock("@/lib/horizon/phone/recordings", () => ({ playRecording: (...args: unknown[]) => playRecording(...args) }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => "client" }))
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => checkRateLimit() }))

import { GET } from "./route"

const CASE = "11111111-1111-4111-8111-111111111111"
const CALL = "22222222-2222-4222-8222-222222222222"
const get = (id = CASE, callId = CALL, query = "") => GET(new Request(`http://localhost/${query}`, { headers: { range: "bytes=0-1" } }), { params: Promise.resolve({ id, callId }) })
const engine = (owned: boolean, callId = CALL) => ({
  userId: "u1",
  repository: { getMine: async () => ({ data: owned ? { id: CASE } : null }), listAudit: async () => ({ data: [{ action: "phone_call_requested", metadata: { callId } }] }) },
})

beforeEach(() => {
  vi.clearAllMocks()
  createCaseEngine.mockResolvedValue(engine(true))
  checkRateLimit.mockReturnValue({ allowed: true, retryAfter: 0 })
  playRecording.mockImplementation(async () => new Response("wav"))
})

it("passes the recording of the caller's own call through", async () => {
  const response = await get()
  expect(response.status).toBe(200)
  expect(await response.text()).toBe("wav")
  expect(playRecording).toHaveBeenLastCalledWith("client", "u1", CALL, "original", "bytes=0-1")
  await get(CASE, CALL, "?sound=retold")
  expect(playRecording).toHaveBeenLastCalledWith("client", "u1", CALL, "retold", "bytes=0-1")
})

it("answers every refusal with its own status and never looks for the sound", async () => {
  expect((await get("nope")).status).toBe(400)
  expect((await get(CASE, CALL, "?sound=../other")).status).toBe(400)
  createCaseEngine.mockResolvedValueOnce({ userId: null, repository: null })
  expect((await get()).status).toBe(401)
  checkRateLimit.mockReturnValueOnce({ allowed: false, retryAfter: 9 })
  expect((await get()).status).toBe(429)
  createCaseEngine.mockResolvedValueOnce(engine(false))
  expect((await get()).status).toBe(404)
  createCaseEngine.mockResolvedValueOnce(engine(true, "33333333-3333-4333-8333-333333333333"))
  expect((await get()).status).toBe(404)
  expect(playRecording).not.toHaveBeenCalled()
})

it("tells a missing recording from an agent that is away", async () => {
  playRecording.mockResolvedValueOnce("missing")
  expect((await get()).status).toBe(404)
  playRecording.mockResolvedValueOnce("unreachable")
  expect((await get()).status).toBe(502)
})
