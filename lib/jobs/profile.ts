import { z } from "zod"

import type { CvData } from "./cv"

/**
 * The job seeker profile: the few facts a company would need to find a person, saved only
 * after the person agreed (the consent box in the CV screen). Pure helpers, shared by the
 * route, the screen and the tests. Nothing here reads the table; no company can read it yet.
 */
export const profileSchema = z
  .object({
    occupation: z.string().trim().min(1).max(120),
    place: z.string().trim().max(120),
    languages: z.array(z.object({ language: z.string().trim().max(120), level: z.string().trim().max(20) }).strict()).max(6),
    licence: z.string().trim().max(120),
    contactEmail: z.string().trim().max(200),
    contactPhone: z.string().trim().max(60),
  })
  .strict()

export type JobSeekerProfile = z.infer<typeof profileSchema>

/** The request body: the profile plus the proof that the box was ticked. */
export const saveProfileBodySchema = z.object({ profile: profileSchema, consent: z.literal(true) }).strict()

/** A profile needs an occupation and one way to reach the person. */
export function profileFromCv(cv: CvData): JobSeekerProfile | null {
  const occupation = cv.goal.trim() || cv.jobs.find((j) => j.role.trim())?.role.trim() || ""
  const contactEmail = cv.email.trim()
  const contactPhone = cv.phone.trim()
  if (!occupation || (!contactEmail && !contactPhone)) return null
  return {
    occupation,
    place: cv.city.trim(),
    languages: cv.languages.filter((l) => l.language.trim()).map((l) => ({ language: l.language.trim(), level: l.level.trim() })),
    licence: cv.licence.trim(),
    contactEmail,
    contactPhone,
  }
}

type Row = { occupation: string; place: string; languages: unknown; licence: string; contact_email: string; contact_phone: string }

export function profileToRow(userId: string, profile: JobSeekerProfile, now: Date = new Date()) {
  return {
    user_id: userId,
    occupation: profile.occupation,
    place: profile.place,
    languages: profile.languages,
    licence: profile.licence,
    contact_email: profile.contactEmail,
    contact_phone: profile.contactPhone,
    consent_at: now.toISOString(),
    updated_at: now.toISOString(),
  }
}

export function rowToProfile(row: Row): JobSeekerProfile | null {
  const parsed = profileSchema.safeParse({
    occupation: row.occupation,
    place: row.place,
    languages: row.languages,
    licence: row.licence,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
  })
  return parsed.success ? parsed.data : null
}

/** The table is added by a migration the owner applies; until then the route answers 503. */
export function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205"
}
