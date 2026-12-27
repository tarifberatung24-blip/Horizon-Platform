import { beforeEach, describe, expect, it, vi } from "vitest"

const rpc = vi.fn()
const remove = vi.fn()
const listUsers = vi.fn()

const client = { rpc, storage: { from: () => ({ remove }) }, auth: { admin: { listUsers } } }

vi.mock("@/lib/notifications/service", () => ({
  createNotificationsServiceClient: () => client,
  emailPendingNotifications: async () => ({ sent: 0, result: "nothing" }),
  notificationLocale: async () => "bg",
  syncNotifications: async () => 0,
}))

const resolveSmtpConfig = vi.fn()
const send = vi.fn()
vi.mock("@/lib/horizon/send/smtp-provider", () => ({ createSmtpProvider: () => ({ send }) }))
const testSmtpConnection = vi.fn()
vi.mock("@/lib/horizon/connectors/store", () => ({ resolveSmtpConfig: () => resolveSmtpConfig() }))
vi.mock("@/lib/horizon/connectors/test", () => ({ testSmtpConnection: () => testSmtpConnection() }))

import { POST } from "./route"

const SECRET = "x".repeat(32)

function request(secret = SECRET) {
  return new Request("http://localhost/api/notifications/run", {
    method: "POST",
    headers: { "x-horizon-cron-secret": secret },
  })
}

describe("notifications run retention", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.NOTIFICATIONS_CRON_SECRET = SECRET
    listUsers.mockResolvedValue({ data: { users: [] }, error: null })
  })

  it("requires the cron secret", async () => {
    expect((await POST(request("wrong"))).status).toBe(401)
  })

  it("checks the mail server without touching users or data", async () => {
    resolveSmtpConfig.mockResolvedValue({ config: { ok: true, config: {} }, source: "environment" })
    testSmtpConnection.mockResolvedValue({ ok: true, latencyMs: 1 })
    const check = new Request("http://localhost/api/notifications/run?check=mail", {
      method: "POST",
      headers: { "x-horizon-cron-secret": SECRET },
    })

    expect(await (await POST(check)).json()).toEqual({ mail: "ok", source: "environment" })
    expect(listUsers).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it("sends the test message to the sender address only", async () => {
    resolveSmtpConfig.mockResolvedValue({ config: { ok: true, config: { from: "sender@example.com" } }, source: "environment" })
    testSmtpConnection.mockResolvedValue({ ok: true, latencyMs: 1 })
    send.mockResolvedValue({ status: "SENT" })
    const check = new Request("http://localhost/api/notifications/run?check=send", {
      method: "POST",
      headers: { "x-horizon-cron-secret": SECRET },
    })

    expect(await (await POST(check)).json()).toEqual({ mail: "sent", source: "environment" })
    expect(send.mock.calls[0][0].to).toBe("sender@example.com")
    expect(listUsers).not.toHaveBeenCalled()
  })

  it("lists expired pages, deletes the objects, then deletes the rows", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "list_expired_vollmacht_scan_pages") {
        return Promise.resolve({ data: ["u/s/1.jpg", "u/s/2.jpg"], error: null })
      }
      if (fn === "delete_vollmacht_scan_pages") return Promise.resolve({ data: 2, error: null })
      return Promise.resolve({ data: 0, error: null })
    })
    remove.mockResolvedValue({ error: null })

    const body = (await (await POST(request())).json()) as { scanPagesPurged: number | null }
    expect(remove).toHaveBeenCalledWith(["u/s/1.jpg", "u/s/2.jpg"])
    expect(rpc).toHaveBeenCalledWith("delete_vollmacht_scan_pages", { paths: ["u/s/1.jpg", "u/s/2.jpg"] })
    expect(body.scanPagesPurged).toBe(2)
  })

  it("keeps the rows when the object delete fails, so nothing is orphaned", async () => {
    rpc.mockImplementation((fn: string) =>
      fn === "list_expired_vollmacht_scan_pages"
        ? Promise.resolve({ data: ["u/s/1.jpg"], error: null })
        : Promise.resolve({ data: 1, error: null }),
    )
    remove.mockResolvedValue({ error: { message: "storage down" } })

    const body = (await (await POST(request())).json()) as { scanPagesPurged: number | null }
    expect(rpc).not.toHaveBeenCalledWith("delete_vollmacht_scan_pages", expect.anything())
    expect(body.scanPagesPurged).toBeNull()
  })

  it("degrades to null when the listing function is missing", async () => {
    rpc.mockImplementation((fn: string) =>
      fn === "list_expired_vollmacht_scan_pages"
        ? Promise.resolve({ data: null, error: { message: "function does not exist" } })
        : Promise.resolve({ data: 0, error: null }),
    )

    const body = (await (await POST(request())).json()) as { scanPagesPurged: number | null }
    expect(body.scanPagesPurged).toBeNull()
    expect(remove).not.toHaveBeenCalled()
  })
})
