import { describe, expect, it } from "vitest"

import { emptyCv, emptyJob } from "./cv"
import { isMissingTableError, profileFromCv, profileToRow, rowToProfile, saveProfileBodySchema } from "./profile"

describe("job seeker profile", () => {
  const cv = { ...emptyCv(), name: "Ivan", goal: " заварчик ", city: "Berlin", email: "i@example.com", phone: "", licence: "B", languages: [{ language: "Deutsch", level: "B1" }, { language: " ", level: "A1" }] }

  it("is built from the CV only with an occupation and a way to reach the person", () => {
    expect(profileFromCv(cv)).toEqual({ occupation: "заварчик", place: "Berlin", languages: [{ language: "Deutsch", level: "B1" }], licence: "B", contactEmail: "i@example.com", contactPhone: "" })
    expect(profileFromCv({ ...cv, email: "", phone: "" })).toBeNull()
    expect(profileFromCv({ ...cv, goal: "" })).toBeNull()
    expect(profileFromCv({ ...cv, goal: "", jobs: [{ ...emptyJob(), role: "Fahrer" }] })?.occupation).toBe("Fahrer")
  })

  it("never saves without consent or with extra fields", () => {
    const profile = profileFromCv(cv)!
    expect(saveProfileBodySchema.safeParse({ profile, consent: true }).success).toBe(true)
    expect(saveProfileBodySchema.safeParse({ profile, consent: false }).success).toBe(false)
    expect(saveProfileBodySchema.safeParse({ profile }).success).toBe(false)
    expect(saveProfileBodySchema.safeParse({ profile: { ...profile, userId: "x" }, consent: true }).success).toBe(false)
  })

  it("round-trips through a row and always takes the user id from the session", () => {
    const profile = profileFromCv(cv)!
    const row = profileToRow("user-1", profile, new Date("2026-12-24T12:00:00Z"))
    expect(row.user_id).toBe("user-1")
    expect(row.consent_at).toBe("2026-12-24T12:00:00.000Z")
    expect(rowToProfile(row)).toEqual(profile)
  })

  it("recognises a table that does not exist yet", () => {
    expect(isMissingTableError({ code: "42P01" })).toBe(true)
    expect(isMissingTableError({ code: "PGRST205" })).toBe(true)
    expect(isMissingTableError({ code: "23505" })).toBe(false)
    expect(isMissingTableError(null)).toBe(false)
  })
})
