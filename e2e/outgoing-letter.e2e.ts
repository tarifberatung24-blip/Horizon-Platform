import { join } from "node:path"
import { expect, test } from "playwright/test"
import bg from "../messages/bg.json"
import { env } from "./helpers"

const copy = bg.outgoingLetter

/**
 * Full flow in a real browser against a deployment: attach a PDF, address,
 * Bulgarian text, German preview, one confirming click. The send step needs a
 * connected Gmail on the test account, so it asserts either "sent" or the
 * explicit "connect Gmail" answer, never a silent success. Runs only with
 * E2E_USER_EMAIL / E2E_USER_PASSWORD and E2E_ALLOW_WRITES=1 (it can send mail).
 */
test.skip(!env.email || !env.password || !env.allowWrites, "needs a test account and E2E_ALLOW_WRITES=1")

test("attach, translate, confirm and send", async ({ page }) => {
  await page.goto("/de/auth/login")
  await page.locator("#email").fill(env.email)
  await page.locator("#password").fill(env.password)
  await page.locator("form button").first().click()
  await page.waitForURL((url) => !url.pathname.includes("/auth/login"), { timeout: 30_000 })

  await page.goto("/bg/email-generator")
  await page.locator('input[type="file"]').setInputFiles(join(process.cwd(), "e2e", "fixtures", "official-letter.pdf"))
  await page.getByLabel(copy.nameLabel).fill("Test Horizon")
  await page.getByLabel(copy.toLabel).fill(env.email)
  await page.getByLabel(copy.textLabel).fill("Моля за удължаване на срока за плащане с един месец.")
  await page.getByRole("button", { name: copy.translate }).click()

  const german = page.getByLabel(copy.germanLabel)
  await expect(german).toBeVisible({ timeout: 60_000 })
  await expect(german).not.toHaveValue("")

  const send = page.getByRole("button", { name: copy.send })
  // An ordinary request must come back complete: signed, nothing left to fill in.
  await expect(german).toHaveValue(/Test Horizon/)
  await expect(german).not.toHaveValue(/\[[^\]]+\]/)
  await expect(send).toBeEnabled()
  await send.click()
  await expect(page.getByText(copy.sent, { exact: true }).or(page.getByText(copy.errors.CUSTOMER_GMAIL_UNAVAILABLE))).toBeVisible({ timeout: 30_000 })
})
