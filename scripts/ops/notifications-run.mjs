/**
 * Runs inside the Fly machine (see .github/workflows/notifications.yml), so the
 * cron secret never leaves the app: `node scripts/ops/notifications-run.mjs check|run`.
 *
 * `check` only tests the mail server. `run` tests it first and writes and sends
 * reminders only when it works; expired pending uploads are swept either way.
 */

const BASE = "http://127.0.0.1:3000"
const PUBLIC_HOST = "horizon-platform.de"

async function post(path) {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "x-horizon-cron-secret": process.env.NOTIFICATIONS_CRON_SECRET ?? "",
      // The links inside the e-mails are built from these.
      "x-forwarded-host": PUBLIC_HOST,
      "x-forwarded-proto": "https",
    },
    signal: AbortSignal.timeout(180_000),
  })
  const body = await response.text()
  console.log(`${path} -> ${response.status} ${body}`)
  if (!response.ok) process.exitCode = 1
  return response.ok ? JSON.parse(body) : null
}

const mode = process.argv[2] === "run" ? "run" : "check"
const mail = await post("/api/notifications/run?check=mail")
if (mail && mail.mail !== "ok") process.exitCode = 1
if (mode === "run") {
  if (mail?.mail === "ok") await post("/api/notifications/run")
  await post("/api/horizon/maintenance/pending-uploads/sweep")
}
