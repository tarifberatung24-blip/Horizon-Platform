import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { GOOGLE_CALLBACK_PATH, googleConsentUrl, googleRedirectUri } from "./google-oauth"

const req = (headers: Record<string, string>) => new Request("http://localhost:3000/api/integrations/google/connect", { headers })

describe("Google OAuth redirect address", () => {
  it("follows the public host the user is on, not a stored setting", () => {
    const uri = googleRedirectUri(req({ "x-forwarded-host": "horizon-platform.de", "x-forwarded-proto": "https" }))
    expect(uri).toBe(`https://horizon-platform.de${GOOGLE_CALLBACK_PATH}`)
  })

  it("never points back to the old Render host or an internal port", () => {
    process.env.HORIZON_GOOGLE_REDIRECT_URI = "https://vzgplattform.onrender.com/api/integrations/google/callback"
    const uri = googleRedirectUri(req({ "x-forwarded-host": "horizon-platform.de" }))
    expect(uri).not.toContain("onrender")
    expect(uri).not.toContain(":3000")
    delete process.env.HORIZON_GOOGLE_REDIRECT_URI
  })

  it("keeps http for local development", () => {
    expect(googleRedirectUri(req({ host: "localhost:3000" }))).toBe("http://localhost:3000/api/integrations/google/callback")
  })

  it("sends the same address to Google in the consent link", () => {
    process.env.HORIZON_GOOGLE_CLIENT_ID = "id"
    process.env.HORIZON_GOOGLE_CLIENT_SECRET = "secret"
    const redirect = googleRedirectUri(req({ "x-forwarded-host": "horizon-platform.de" }))
    const url = new URL(googleConsentUrl("state-1", redirect))
    expect(url.searchParams.get("redirect_uri")).toBe(redirect)
    delete process.env.HORIZON_GOOGLE_CLIENT_ID
    delete process.env.HORIZON_GOOGLE_CLIENT_SECRET
  })
})
