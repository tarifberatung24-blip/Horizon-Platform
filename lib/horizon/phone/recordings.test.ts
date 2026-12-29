import type { SupabaseClient } from "@supabase/supabase-js"
import { beforeEach, expect, it, vi } from "vitest"

const agent = vi.hoisted(() => ({ read: vi.fn(), forget: vi.fn() }))
vi.mock("./agent-client", () => ({ PHONE_SOUNDS: ["original", "retold"], readPhoneSound: agent.read, forgetPhoneSound: agent.forget }))
import { keepRecordings, partOf, playRecording } from "./recordings"

const wav = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).buffer
const bytes = async (response: Response) => [...new Uint8Array(await response.arrayBuffer())]
const storage = (upload: (path: string) => { message: string } | null) => {
  const calls: string[] = []
  const bucket = {
    upload: async (path: string) => {
      calls.push(path)
      return { error: upload(path) }
    },
    createSignedUrl: async () => ({ data: null, error: { message: "not found" } }),
  }
  return { calls, supabase: { storage: { from: () => bucket } } as unknown as SupabaseClient }
}
beforeEach(() => {
  agent.read.mockReset().mockResolvedValue(wav)
  agent.forget.mockReset()
})

it("answers the byte ranges an iPhone asks for", async () => {
  const first = partOf(wav, "bytes=0-1")
  expect([first.status, first.headers.get("Content-Range"), await bytes(first)]).toEqual([206, "bytes 0-1/10", [0, 1]])
  expect(await bytes(partOf(wav, "bytes=7-"))).toEqual([7, 8, 9])
  expect(await bytes(partOf(wav, "bytes=-2"))).toEqual([8, 9])
  expect(await bytes(partOf(wav, "bytes=8-99"))).toEqual([8, 9])
  expect(partOf(wav, "bytes=10-").status).toBe(416)
  expect([partOf(wav, null).status, partOf(wav, "nonsense").status]).toEqual([200, 200])
})

it("keeps both sounds under the person's own folder, then the agent forgets them", async () => {
  const { calls, supabase } = storage(() => null)
  expect(await keepRecordings(supabase, "user", "call")).toBe(true)
  expect(calls.sort()).toEqual(["user/call/original.wav", "user/call/retold.wav"])
  expect(agent.forget).toHaveBeenCalledWith("call")
})

it("counts a sound that is already there or never existed as kept", async () => {
  agent.read.mockImplementation(async (_id: string, sound: string) => (sound === "retold" ? "missing" : wav))
  expect(await keepRecordings(storage(() => ({ message: "The resource already exists" })).supabase, "user", "call")).toBe(true)
})

it("lets the agent keep the sound when saving failed or it could not be read", async () => {
  expect(await keepRecordings(storage((path) => (path.endsWith("retold.wav") ? { message: "bucket not found" } : null)).supabase, "user", "call")).toBe(false)
  agent.read.mockResolvedValue("unreachable")
  expect(await keepRecordings(storage(() => null).supabase, "user", "call")).toBe(false)
  expect(agent.forget).not.toHaveBeenCalled()
})

it("plays from the agent while the account does not have it", async () => {
  const played = await playRecording(storage(() => null).supabase, "user", "call", "original", "bytes=0-0")
  expect(played).toBeInstanceOf(Response)
  expect((played as Response).status).toBe(206)
  agent.read.mockResolvedValue("missing")
  expect(await playRecording(storage(() => null).supabase, "user", "call", "original", null)).toBe("missing")
})
