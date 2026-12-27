import { describe, expect, it } from "vitest"
import { isOnboardingServiceId, onboardingServices, serviceCatalog } from "./service-catalog"

describe("onboarding service catalog", () => {
  it("offers user-meaningful functions and excludes dashboard, forum and profile", () => {
    const ids = onboardingServices.map((entry) => entry.id)
    expect(ids).toContain("email-generator")
    // MVP freeze: frozen functions are not offered, but their ids stay valid for saved choices.
    expect(ids).not.toContain("contracts")
    expect(ids).not.toContain("vollmacht")
    expect(isOnboardingServiceId("contracts")).toBe(true)
    expect(ids).not.toContain("dashboard")
    expect(ids).not.toContain("forum")
    expect(ids).not.toContain("profile")
    expect(ids.length).toBe(serviceCatalog.filter((entry) => entry.onboarding && entry.benefit).length)
  })

  it("gives every offered function a short benefit in both languages", () => {
    for (const entry of onboardingServices) {
      expect(entry.onboarding).toBe(true)
      expect(entry.benefit?.bg.trim()).toBeTruthy()
      expect(entry.benefit?.de.trim()).toBeTruthy()
      expect(isOnboardingServiceId(entry.id)).toBe(true)
    }
    expect(isOnboardingServiceId("dashboard")).toBe(false)
    expect(isOnboardingServiceId("nope")).toBe(false)
  })
})
