/**
 * Completeness of the financial profile, in percent.
 *
 * Not "filled fields * 25": the fields differ in how much the checks (contracts, tax, benefits)
 * need them. Income and fixed costs decide most results, household size and employment less.
 * A field the person chose not to share ("prefer not to say") is respected but adds nothing,
 * because the checks still lack that data. No database column is involved; the number is stored
 * in the existing `profiles.completeness`.
 */

export const PREFER_NOT_TO_SAY = "prefer_not_to_say"

export type ProfileFieldKey = "employment_status" | "household_size" | "monthly_income" | "monthly_fixed_costs"

export const PROFILE_FIELD_WEIGHTS: Readonly<Record<ProfileFieldKey, number>> = {
  monthly_income: 30,
  monthly_fixed_costs: 30,
  household_size: 20,
  employment_status: 20,
}

export type ProfileFormValues = Record<ProfileFieldKey, string>
export type ProfileDeclined = Record<ProfileFieldKey, boolean>

function isFilled(key: ProfileFieldKey, raw: string): boolean {
  const value = raw.trim()
  if (!value || value === PREFER_NOT_TO_SAY) return false
  if (key === "employment_status") return true
  const number = Number(value)
  if (!Number.isFinite(number)) return false
  // A household has at least one person; income and costs may be 0.
  return key === "household_size" ? number >= 1 : number >= 0
}

export function profileCompleteness(values: ProfileFormValues, declined: Partial<ProfileDeclined> = {}): number {
  let total = 0
  for (const key of Object.keys(PROFILE_FIELD_WEIGHTS) as ProfileFieldKey[]) {
    if (declined[key]) continue
    if (isFilled(key, values[key])) total += PROFILE_FIELD_WEIGHTS[key]
  }
  return total
}
