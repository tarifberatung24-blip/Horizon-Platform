import { join } from "node:path"
import { expect, test, type Page } from "playwright/test"
import bg from "../messages/bg.json"
import { env } from "./helpers"

const chat = bg.chat
const cost = chat.costReduction
const contractFlow = chat.contractFlow
const router = chat.documentRouter
const emailGen = chat.emailGenerator

const fixture = (name: string) => join(process.cwd(), "e2e", "fixtures", name)

async function signIn(page: Page) {
  await page.goto("/de/auth/login")
  await page.locator("#email").fill(env.email)
  await page.locator("#password").fill(env.password)
  await page.locator("form button").first().click()
  await page.waitForURL((url) => !url.pathname.includes("/auth/login"), { timeout: 30_000 })
}

function attachInput(page: Page) {
  return page.locator(`button[aria-label="${chat.attach}"] + input[type="file"]`)
}

async function startCostReduction(page: Page) {
  await page.goto("/bg/dashboard?start=kosten-senken")
  await expect(page.getByRole("log", { name: chat.logLabel })).toBeVisible()
  await expect(page.getByText(cost.title, { exact: true })).toBeVisible()

  await page.getByRole("button", { name: "Ток", exact: true }).click()
  await page.getByRole("button", { name: cost.next, exact: true }).click()

  await expect(page.getByRole("heading", { name: cost.step2Title })).toBeVisible()
  await page.getByRole("button", { name: cost.skip, exact: true }).click()

  await expect(page.getByRole("heading", { name: cost.step3Title })).toBeVisible()
  await page.getByLabel(cost.step3Fields.postcode, { exact: true }).fill("10115")
  await page.getByLabel(cost.step3Fields.current_provider, { exact: true }).fill("Stadtwerke Test GmbH")
  await page.getByLabel(cost.step3Fields.annual_consumption_kwh, { exact: true }).fill("2000")
  await page.getByLabel(cost.step3Fields.monthly_payment_eur, { exact: true }).fill("85,50")
  await page.getByRole("button", { name: cost.next, exact: true }).click()

  await expect(page.getByRole("heading", { name: cost.step4Title })).toBeVisible()
  await page.getByLabel(cost.fields.firstName, { exact: true }).fill("Max")
  await page.getByLabel(cost.fields.lastName, { exact: true }).fill("Mustermann")
  await page.getByLabel(cost.fields.email, { exact: true }).fill("e2e@example.invalid")
  await page.getByLabel(cost.fields.mobile, { exact: true }).fill("+4915112345678")
}

test.describe("chat MVP", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!env.email || !env.password, "E2E_USER_EMAIL / E2E_USER_PASSWORD not set")
    await signIn(page)
  })

  test("email-generator start shows the chat and first-task card", async ({ page }) => {
    await page.goto("/bg/dashboard?start=email-generator")
    await expect(page.getByRole("log", { name: chat.logLabel })).toBeVisible()
    await expect(page.getByLabel(chat.inputLabel, { exact: true })).toBeVisible()
    await expect(page.getByText(chat.welcome, { exact: true })).toBeVisible()
    await expect(page.getByText("Твоята първа функция", { exact: true })).toBeVisible()
    await expect(page.getByText(emailGen.recipientLabel, { exact: true })).toBeVisible()
    await expect(page.getByLabel(emailGen.descriptionLabel, { exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: emailGen.generate, exact: true })).toBeDisabled()
  })

  test("email generator returns German and Bulgarian text with copy and download", async ({ page }) => {
    test.skip(!env.allowWrites, "E2E_ALLOW_WRITES=1 is required: this test submits the letter form")
    test.setTimeout(120_000)
    await page.goto("/bg/dashboard?start=email-generator")
    await page.getByRole("button", { name: "Jobcenter", exact: true }).click()
    await page.getByLabel(emailGen.descriptionLabel, { exact: true }).fill(
      "Моля, изпратете ми потвърждение, че заявлението ми е получено.",
    )
    await page.getByRole("button", { name: emailGen.generate, exact: true }).click()

    await expect(page.getByRole("heading", { name: emailGen.germanVersion })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole("heading", { name: emailGen.bulgarianVersion })).toBeVisible()
    await expect(page.locator('pre[lang="de"]')).not.toBeEmpty()
    await expect(page.locator('pre[lang="bg"]')).not.toBeEmpty()
    await expect(page.getByRole("button", { name: emailGen.copy, exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: emailGen.downloadTxt, exact: true })).toBeVisible()
  })

  test("email start shows the Gmail connect link without following OAuth", async ({ page }) => {
    await page.goto("/bg/dashboard?start=email")
    await expect(page.getByRole("log", { name: chat.logLabel })).toBeVisible()

    const notConfigured = page.getByText("Връзката с Gmail не е конфигурирана на този сървър.")
    if (await notConfigured.isVisible().catch(() => false)) {
      test.skip(true, "Google OAuth is not configured in this environment")
    }

    const connected = page.getByText("Свързан адрес", { exact: true })
    if (await connected.isVisible().catch(() => false)) {
      await expect(connected).toBeVisible()
      const reconnect = page.getByRole("link", { name: /Свържи Gmail/ })
      if ((await reconnect.count()) > 0) {
        await expect(reconnect.first()).toBeVisible()
        expect(await reconnect.first().getAttribute("href")).toContain("/api/integrations/google/connect")
      }
      return
    }

    const connect = page.getByRole("link", { name: "Свържи Gmail", exact: true })
    await expect(connect).toBeVisible()
    expect(await connect.getAttribute("href")).toContain("/api/integrations/google/connect")
  })

  test("uploading an official letter PDF shows the letter badge and explanation", async ({ page }) => {
    test.skip(!env.allowWrites, "E2E_ALLOW_WRITES=1 is required: this test uploads a document")
    test.setTimeout(120_000)
    await page.goto("/bg/dashboard")
    await attachInput(page).setInputFiles(fixture("official-letter.pdf"))

    await expect(page.getByText(router.kinds.letter, { exact: true })).toBeVisible({ timeout: 90_000 })
    await expect(page.getByRole("link", { name: chat.letter.details })).toBeVisible()
  })

  test("uploading a contract PDF shows the contract card with provider and contract number", async ({ page }) => {
    test.skip(!env.allowWrites, "E2E_ALLOW_WRITES=1 is required: this test uploads a document")
    test.setTimeout(120_000)
    await page.goto("/bg/dashboard")
    await attachInput(page).setInputFiles(fixture("contract.pdf"))

    await expect(page.getByText(router.kinds.contract, { exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole("button", { name: router.notThis, exact: true })).toBeVisible()
    await expect(page.getByLabel("Доставчик", { exact: true })).toHaveValue("Stadtwerke Test GmbH")
    await expect(page.getByLabel("Номер на договора", { exact: true })).toHaveValue("TEST-2026-001")
  })

  test("editing and saving a contract then preparing a Kündigung shows German text", async ({ page }) => {
    test.skip(!env.allowWrites, "E2E_ALLOW_WRITES=1 is required: this test uploads, saves and creates a draft")
    test.setTimeout(120_000)
    await page.goto("/bg/dashboard")
    await attachInput(page).setInputFiles(fixture("contract.pdf"))
    await expect(page.getByText(router.kinds.contract, { exact: true })).toBeVisible({ timeout: 60_000 })

    const contractNumber = page.getByLabel("Номер на договора", { exact: true })
    await contractNumber.fill("TEST-2026-002")
    await page.getByRole("button", { name: contractFlow.save, exact: true }).click()
    await expect(page.getByText(contractFlow.saved, { exact: true })).toBeVisible({ timeout: 30_000 })

    await page.getByRole("button", { name: contractFlow.cancelContract, exact: true }).click()
    const letter = page.locator('pre[lang="de"]')
    await expect(letter).toBeVisible({ timeout: 30_000 })
    await expect(letter).toContainText("Kündigung")
    await expect(letter).toContainText("TEST-2026-002")
  })

  test("kosten-senken steps 1-4 fill synthetic values and submit stays disabled without consent", async ({ page }) => {
    await startCostReduction(page)
    const submit = page.getByRole("button", { name: cost.submit, exact: true })
    await expect(submit).toBeDisabled()
    const consent = page.getByLabel(/Съгласен съм/)
    await consent.check()
    await expect(submit).toBeEnabled()
  })

  test("kosten-senken submit creates the request", async ({ page }) => {
    test.skip(!env.allowWrites, "E2E_ALLOW_WRITES=1 is required: this test submits the request")
    await startCostReduction(page)
    const submit = page.getByRole("button", { name: cost.submit, exact: true })
    await expect(submit).toBeDisabled()
    await page.getByLabel(/Съгласен съм/).check()
    await expect(submit).toBeEnabled()
    await submit.click()
    await expect(page.getByText(cost.submitted, { exact: true })).toBeVisible({ timeout: 30_000 })
  })
})
