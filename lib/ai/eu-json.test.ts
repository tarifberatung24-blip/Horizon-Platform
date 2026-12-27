import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"

vi.mock("server-only", () => ({}))

import { generateEuJson } from "./eu-json"
import { analyzeBescheidInEu } from "@/lib/home-office/cerebras-provider"
import { extractContractInEu } from "@/lib/contracts/extraction"

const fetchMock = vi.fn()
const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
const schema = z.object({ a: z.string() }).strict()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  vi.stubEnv("HORIZON_BUILD_MODE", "on")
  vi.stubEnv("HORIZON_CHAT_AI_ALLOWED_HOSTS", "")
  vi.stubEnv("MISTRAL_API_KEY", "")
  vi.stubEnv("GROQ_API_KEY", "g")
  vi.stubEnv("CEREBRAS_API_KEY", "c")
  vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "o")
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("generateEuJson", () => {
  it("returns null and calls nobody without OVH, so the caller keeps its older provider", async () => {
    vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "")
    expect(await generateEuJson({ schema, system: "s", text: "t" })).toBeNull()
    expect(await analyzeBescheidInEu("t")).toBeNull()
    expect(await extractContractInEu("t")).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("asks OVH for a JSON object and does not cut a long answer", async () => {
    const long = "x".repeat(9000)
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ a: long })))
    expect(await generateEuJson({ schema, system: "s", text: "t" })).toEqual({ a: long })
    expect(String(fetchMock.mock.calls[0][0])).toContain("ovh.net")
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ response_format: { type: "json_object" }, max_tokens: 16000 })
  })

  it("gives a long document 120 seconds, not the chat's shorter wait", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout")
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ a: "x" })))
    await generateEuJson({ schema, system: "s", text: "t" })
    expect(timeout).toHaveBeenCalledWith(120_000)
    timeout.mockRestore()
  })

  it("throws a code only on unreadable or wrong answers", async () => {
    for (const content of ["not json", JSON.stringify({ a: 1 }), JSON.stringify({ a: "x", invented: true })]) {
      fetchMock.mockResolvedValueOnce(answer(content))
      await expect(generateEuJson({ schema, system: "s", text: "secret text" })).rejects.toThrow(/^AI_INVALID_ANSWER$/)
    }
  })

  it("never reaches a US provider when OVH fails", async () => {
    fetchMock.mockImplementation(async () => new Response("down", { status: 503 }))
    await expect(analyzeBescheidInEu("t")).rejects.toThrow("CHAT_MODEL_FAILED")
    await expect(extractContractInEu("t")).rejects.toThrow("CHAT_MODEL_FAILED")
    expect(fetchMock.mock.calls.every(([url]) => String(url).includes("ovh.net"))).toBe(true)
  })
})
