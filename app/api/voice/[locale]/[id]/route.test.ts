import { describe, expect, it } from "vitest"

import { GET } from "./route"

const call = (locale: string, id: string) =>
  GET(new Request("http://localhost/api/voice"), { params: Promise.resolve({ locale, id }) })

describe("GET /api/voice/[locale]/[id]", () => {
  it("streams a recorded mp3", async () => {
    const res = await call("bg", "guide")
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("audio/mpeg")
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(10_000)
  })

  it("answers 404 for an unknown id, a bad locale, a path trick and a missing recording", async () => {
    expect((await call("bg", "nope")).status).toBe(404)
    expect((await call("ro", "guide")).status).toBe(404)
    expect((await call("bg", "../../../package")).status).toBe(404)
    expect((await call("de", "forum")).status).toBe(404)
  })

  it("serves the agent's German test call for both languages", async () => {
    for (const locale of ["bg", "de"]) {
      const response = await GET(new Request("http://localhost"), { params: Promise.resolve({ locale, id: "agent" }) })
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toBe("audio/mpeg")
    }
  })

  it("answers byte ranges, which Safari needs for audio", async () => {
    const ask = (range: string) => GET(new Request("http://localhost", { headers: { range } }), { params: Promise.resolve({ locale: "de", id: "guide" }) })
    const first = await ask("bytes=0-1")
    expect(first.status).toBe(206)
    expect(first.headers.get("content-range")).toMatch(/^bytes 0-1\/\d+$/)
    expect((await first.arrayBuffer()).byteLength).toBe(2)
    expect((await ask("bytes=999999999-")).status).toBe(416)
  })
})
