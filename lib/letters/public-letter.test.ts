import { describe, expect, it } from "vitest"
import { publicLetterClientIp, publicLetterEnabled } from "./public-letter"

describe("publicLetterEnabled", () => {
  it("is closed in production by default, even with build mode on", () => {
    expect(publicLetterEnabled({ NODE_ENV: "production", HORIZON_BUILD_MODE: "on" })).toBe(false)
  })
  it("opens outside production and when switched on; off always wins", () => {
    expect(publicLetterEnabled({ NODE_ENV: "development" })).toBe(true)
    expect(publicLetterEnabled({ NODE_ENV: "production", HORIZON_PUBLIC_LETTER: "on" })).toBe(true)
    expect(publicLetterEnabled({ NODE_ENV: "development", HORIZON_PUBLIC_LETTER: "off" })).toBe(false)
  })
})

describe("publicLetterClientIp", () => {
  it("prefers the edge-set Fly address over a client-supplied forwarded header", () => {
    const request = new Request("https://x.test", { headers: { "fly-client-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" } })
    expect(publicLetterClientIp(request)).toBe("203.0.113.7")
  })
})
