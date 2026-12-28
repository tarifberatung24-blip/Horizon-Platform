import { beforeEach, expect, it, vi } from "vitest"

const createCaseEngine = vi.fn()
const isPhoneAvailable = vi.fn()
const readPhoneRecording = vi.fn()
const checkRateLimit = vi.fn()
vi.mock("@/lib/horizon/case", () => ({ createCaseEngine: () => createCaseEngine() }))
vi.mock("@/lib/horizon/phone/agent-client", () => ({ isPhoneAvailable: () => isPhoneAvailable(), readPhoneRecording: (id: string) => readPhoneRecording(id) }))
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => checkRateLimit() }))

import { GET } from "./route"

const CASE = "11111111-1111-4111-8111-111111111111"
const CALL = "22222222-2222-4222-8222-222222222222"
const get = (id = CASE, callId = CALL) => GET(new Request("http://localhost/"), { params: Promise.resolve({ id, callId }) })
const engine = (owned: boolean, callId = CALL) => ({
  userId: "u1",
  repository: { getMine: async () => ({ data: owned ? { id: CASE } : null }), listAudit: async () => ({ data: [{ action: "phone_call_requested", metadata: { callId } }] }) },
})

beforeEach(() => {
  vi.clearAllMocks()
  createCaseEngine.mockResolvedValue(engine(true))
  isPhoneAvailable.mockReturnValue(true)
  checkRateLimit.mockReturnValue({ allowed: true, retryAfter: 0 })
  readPhoneRecording.mockImplementation(async () => new Response("wav"))
})

it("passes the recording of the caller's own call through", async () => {
  const response = await get()
  expect(response.status).toBe(200)
  expect(await response.text()).toBe("wav")
  expect(response.headers.get("Cache-Control")).toBe("private, no-store")
})

it("answers every refusal with its own status and never asks the agent", async () => {
  expect((await get("nope")).status).toBe(400)
  createCaseEngine.mockResolvedValueOnce({ userId: null, repository: null })
  expect((await get()).status).toBe(401)
  isPhoneAvailable.mockReturnValueOnce(false)
  expect((await get()).status).toBe(503)
  checkRateLimit.mockReturnValueOnce({ allowed: false, retryAfter: 9 })
  expect((await get()).status).toBe(429)
  createCaseEngine.mockResolvedValueOnce(engine(false))
  expect((await get()).status).toBe(404)
  createCaseEngine.mockResolvedValueOnce(engine(true, "33333333-3333-4333-8333-333333333333"))
  expect((await get()).status).toBe(404)
  expect(readPhoneRecording).not.toHaveBeenCalled()
})

it("tells a missing recording from an agent that is away", async () => {
  readPhoneRecording.mockResolvedValueOnce(new Response(null, { status: 404 }))
  expect((await get()).status).toBe(404)
  readPhoneRecording.mockResolvedValueOnce(null)
  expect((await get()).status).toBe(502)
})
