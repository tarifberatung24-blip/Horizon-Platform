import { afterEach, describe, expect, it, vi } from "vitest"
import { POST } from "./route"

afterEach(() => vi.restoreAllMocks())

const post = (body: unknown, ip = "203.0.113.7") =>
  POST(new Request("http://localhost/api/affiliate/funnel", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }))

describe("POST /api/affiliate/funnel", () => {
  it("logs one anonymous line and answers 204", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    const response = await post({ event: "copy", product: "kfz", locale: "de" }, "203.0.113.10")
    expect(response.status).toBe(204)
    expect(info).toHaveBeenCalledOnce()
    const line = String(info.mock.calls[0][0])
    expect(JSON.parse(line)).toEqual({ event: "affiliate_funnel", step: "copy", product: "kfz", locale: "de" })
    expect(line).not.toContain("203.0.113.10")
  })

  it("rejects an invalid body without logging", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    expect((await post({ event: "nope", product: "kfz" }, "203.0.113.11")).status).toBe(400)
    expect((await post("not json", "203.0.113.12")).status).toBe(400)
    expect(info).not.toHaveBeenCalled()
  })
})
