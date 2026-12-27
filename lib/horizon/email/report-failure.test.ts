import { beforeEach, describe, expect, it, vi } from "vitest"

const captureMessage = vi.fn()
vi.mock("@sentry/nextjs", () => ({ captureMessage: (...a: unknown[]) => captureMessage(...a) }))

import { reportGoogleOAuthFailure } from "./report-failure"

describe("reportGoogleOAuthFailure", () => {
  beforeEach(() => captureMessage.mockClear())

  it("sends only the stage and a cleaned code", () => {
    reportGoogleOAuthFailure("callback_failed", "google_token_exchange_failed:invalid_grant user@example.com")
    const [message, options] = captureMessage.mock.calls[0]
    expect(message).not.toContain("@")
    expect(message).not.toContain(" user")
    expect(options.tags.stage).toBe("callback_failed")
    expect(options.tags.code).not.toMatch(/[@. ]/)
  })

  it("never throws", () => {
    captureMessage.mockImplementationOnce(() => { throw new Error("x") })
    expect(() => reportGoogleOAuthFailure("state_invalid", "x")).not.toThrow()
  })
})
