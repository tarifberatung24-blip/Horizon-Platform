import { describe, expect, it } from "vitest"
import { PREFER_NOT_TO_SAY, PROFILE_FIELD_WEIGHTS, profileCompleteness } from "./completeness"

const empty = { employment_status: "", household_size: "", monthly_income: "", monthly_fixed_costs: "" }

describe("profileCompleteness", () => {
  it("weights add up to 100", () => {
    expect(Object.values(PROFILE_FIELD_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(100)
  })

  it("is 0 for an empty form and 100 for a full one", () => {
    expect(profileCompleteness(empty)).toBe(0)
    expect(profileCompleteness({ employment_status: "Angestellt", household_size: "2", monthly_income: "2400", monthly_fixed_costs: "1100" })).toBe(100)
  })

  it("weights income and costs higher than household and employment", () => {
    expect(profileCompleteness({ ...empty, monthly_income: "2400" })).toBe(30)
    expect(profileCompleteness({ ...empty, household_size: "3" })).toBe(20)
  })

  it("counts 0 income as an answer but not a household of 0 or text in a number field", () => {
    expect(profileCompleteness({ ...empty, monthly_income: "0" })).toBe(30)
    expect(profileCompleteness({ ...empty, household_size: "0" })).toBe(0)
    expect(profileCompleteness({ ...empty, monthly_income: "viel" })).toBe(0)
  })

  it("adds nothing for a field the person prefers not to share", () => {
    expect(profileCompleteness({ ...empty, employment_status: PREFER_NOT_TO_SAY })).toBe(0)
    expect(profileCompleteness({ ...empty, monthly_income: "2400" }, { monthly_income: true })).toBe(0)
  })
})
