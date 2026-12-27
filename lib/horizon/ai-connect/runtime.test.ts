import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/horizon/ai-connect/provider-store", () => ({ listCustomProviders: async () => [], listRemovedProviderIds: async () => [] }))

import { streamHorizonAssistant } from "./runtime"

const fetchMock = vi.fn()
const input = { system: "s", messages: [{ role: "user" as const, content: "hi" }], signal: new AbortController().signal }
const sse = () => new Response('data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}\n\ndata: {"choices":[{"delta":{"content":"Здравей"}}]}\n\ndata: [DONE]\n\n', { status: 200 })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  for (const name of ["HORIZON_AI_ROUTING_PROVIDER", "HORIZON_AI_FALLBACK_PROVIDER", "HORIZON_CHAT_AI_ALLOWED_HOSTS", "HORIZON_GROQ_BASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]) vi.stubEnv(name, "")
  vi.stubEnv("HORIZON_BUILD_MODE", "on")
  vi.stubEnv("GROQ_API_KEY", "g")
  vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "o")
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("case assistant provider", () => {
  it("answers through OVH by default, with room for the thinking, and shows only the answer", async () => {
    fetchMock.mockResolvedValueOnce(sse())
    const result = await streamHorizonAssistant(input)
    expect(result.provider).toBe("ovh")
    expect(await new Response(result.stream).text()).toBe("Здравей")
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions")
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ model: "Qwen3.8-27B", max_tokens: 6000 })
  })

  it("does not hand case content to a fallback provider when OVH fails", async () => {
    vi.stubEnv("HORIZON_AI_FALLBACK_PROVIDER", "groq")
    fetchMock.mockImplementation(async () => new Response("bad", { status: 400 }))
    await expect(streamHorizonAssistant(input)).rejects.toThrow()
    expect(fetchMock.mock.calls.every(([url]) => String(url).includes("ovh.net"))).toBe(true)
  })

  it("keeps Groq as the default without the OVH key", async () => {
    vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "")
    fetchMock.mockResolvedValueOnce(sse())
    expect((await streamHorizonAssistant(input)).provider).toBe("groq")
  })
})
