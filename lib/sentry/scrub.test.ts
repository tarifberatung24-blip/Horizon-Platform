import { describe, expect, it } from "vitest"
import type { ErrorEvent } from "@sentry/nextjs"
import { maskText, scrubEvent } from "./scrub"

describe("sentry scrub", () => {
  it("removes user, extras, bodies, cookies and query strings", () => {
    const event = {
      type: undefined,
      user: { email: "a@b.de", ip_address: "1.2.3.4" },
      extra: { letter: "Sehr geehrter Herr Muster" },
      request: {
        url: "https://horizon-platform.de/api/documents/explain?id=42",
        method: "POST",
        data: "Brieftext",
        cookies: { sb: "secret" },
        headers: { authorization: "Bearer x" },
        query_string: "id=42",
      },
      exception: {
        values: [
          {
            type: "Error",
            value: "Failed for max@example.com tel +49 170 1234567",
            stacktrace: { frames: [{ filename: "a.ts", lineno: 3, context_line: "const iban = 'DE89'", pre_context: ["x"], post_context: ["y"], vars: { a: 1 } }] },
          },
        ],
      },
      breadcrumbs: [
        { category: "console", message: "Brieftext" },
        { category: "fetch", data: { url: "https://x.de/a?token=1" } },
      ],
    } as unknown as ErrorEvent
    const out = scrubEvent(event)
    expect(out.user).toBeUndefined()
    expect(out.extra).toBeUndefined()
    expect(out.request).toEqual({ url: "https://horizon-platform.de/api/documents/explain", method: "POST" })
    expect(out.exception?.values?.[0].value).toBe("Failed for [email] tel [number]")
    expect(out.exception?.values?.[0].stacktrace?.frames?.[0]).toEqual({ filename: "a.ts", lineno: 3 })
    expect(out.breadcrumbs).toHaveLength(1)
    expect(out.breadcrumbs?.[0].data).toEqual({ url: "https://x.de/a" })
  })

  it("masks IBANs and shortens long messages", () => {
    expect(maskText("IBAN DE89 3704 0044 0532 0130 00 fehlt")).toContain("[iban]")
    expect(maskText("x".repeat(500)).length).toBeLessThanOrEqual(201)
  })
})
