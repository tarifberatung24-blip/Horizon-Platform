import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const send = vi.fn()
vi.mock("@/lib/horizon/connectors/store", () => ({ resolveSmtpConfig: async () => ({ config: { ok: true, config: {} } }) }))
vi.mock("@/lib/horizon/send/smtp-provider", () => ({ createSmtpProvider: () => ({ send }) }))

import { emailPendingNotifications, syncNotifications } from "./service"

type Row = Record<string, unknown>

/** A minimal Supabase stand-in: every filter is a no-op, each table answers with its rows. */
function fakeClient(tables: Record<string, Row[]>) {
  const written: Row[] = []
  const filters: Array<[string, string, unknown]> = []
  const from = (table: string) => {
    const rows = tables[table] ?? []
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, count: rows.length, error: null }),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      upsert: async (drafts: Row[]) => {
        written.push(...drafts)
        return { error: null }
      },
    }
    for (const name of ["select", "eq", "in", "is", "neq", "gte", "order", "limit", "update"]) {
      query[name] = (...args: unknown[]) => {
        if (name === "in") filters.push([table, String(args[0]), args[1]])
        return query
      }
    }
    return query
  }
  return { client: { from } as never, written, filters }
}

const user = { id: "u1", email: "test@example.com", locale: "bg" as const }
const pending = [{ id: "n1", kind: "deadline_7", payload: { title: "Test", date: "2026-10-12", daysLeft: 3 }, created_at: "2026-10-09T00:00:00Z" }]
const now = new Date("2026-10-09T06:00:00Z")

describe("e-mail reminders are opt-in", () => {
  beforeEach(() => {
    send.mockReset()
    send.mockResolvedValue({ status: "SENT", acceptedAt: now.toISOString() })
  })

  it.each([
    ["no preference saved", []],
    ["switched off", [{ email_enabled: false }]],
  ])("sends nothing: %s", async (_label, preference) => {
    const { client } = fakeClient({ notification_preferences: preference, user_notifications: pending })
    expect(await emailPendingNotifications(client, user, "https://example.com", now)).toEqual({ result: "disabled", sent: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it("sends a deadline reminder once the user switched it on", async () => {
    const { client, filters } = fakeClient({ notification_preferences: [{ email_enabled: true }], user_notifications: pending })
    expect(await emailPendingNotifications(client, user, "https://example.com", now)).toEqual({ result: "sent", sent: 1 })
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "test@example.com" }))
    expect(filters).toContainEqual(["user_notifications", "kind", expect.not.arrayContaining(["report_monthly"])])
  })

  it("writes only deadline notifications, no reports or nudges", async () => {
    const { client, written } = fakeClient({
      profiles: [{ created_at: "2026-01-01T00:00:00Z" }],
      households: [{ id: "h1" }],
      contracts: [{ id: "c1", title: "Strom", cancellation_deadline: "2026-10-12" }],
    })
    await syncNotifications(client, "u1", now)
    expect(written.map((row) => row.kind)).toEqual(["deadline_7"])
  })
})
