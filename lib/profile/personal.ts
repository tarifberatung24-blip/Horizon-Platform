import { z } from "zod"

/** Name, birth date and phone number the person edits on the profile page. */
export type PersonalData = { firstName: string; lastName: string; birthDate: string; phone: string }

export const PHONE_MAX = 40
export const BIRTH_DATE_MIN = "1900-01-01"

export function isValidBirthDate(value: string, today = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  // Rejects dates such as 2000-02-31, which Date would silently move into March.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false
  return value >= BIRTH_DATE_MIN && value <= today.toISOString().slice(0, 10)
}

export function isValidPhone(value: string): boolean {
  if (value.length > PHONE_MAX || !/^\+?[0-9 ()/.-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, "").length
  return digits >= 6 && digits <= 15
}

export const personalDataSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  // Empty means "no value"; leaving the field out keeps what is stored.
  birthDate: z.string().trim().refine((value) => value === "" || isValidBirthDate(value)).optional(),
  phone: z.string().trim().refine((value) => value === "" || isValidPhone(value)).optional(),
})

export type PersonalDataError = "name" | "birthDate" | "phone" | "save"
