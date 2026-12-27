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
})
