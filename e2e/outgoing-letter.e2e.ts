import { join } from "node:path"
import { expect, test } from "playwright/test"
import bg from "../messages/bg.json"
import { env } from "./helpers"

const copy = bg.outgoingLetter

/**
 * Full flow in a real browser against a deployment: attach a PDF, address,
 * Bulgarian text, German preview, one confirming click. The send step needs a
 * connected Gmail on the test account; without one the prefilled link to the
 * person's own mail app must be there instead. Runs only with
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

  // An ordinary request must come back complete: signed, nothing left to fill in.
  await expect(german).toHaveValue(/Test Horizon/)
  await expect(german).not.toHaveValue(/\[[^\]]+\]/)
  const ownMail = page.getByRole("link", { name: bg.ownMail.open })
  const send = page.getByRole("button", { name: copy.send })
  await expect(ownMail.or(send)).toBeVisible()
  if (await ownMail.isVisible()) {
    await expect(ownMail).toHaveAttribute("href", /^mailto:/)
    return
  }
  await expect(send).toBeEnabled()
  await send.click()
  await expect(page.getByText(copy.sent, { exact: true }).or(ownMail)).toBeVisible({ timeout: 30_000 })
})
