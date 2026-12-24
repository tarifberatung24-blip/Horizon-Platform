import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/admin/audit", () => ({ recordAdminAudit: vi.fn() }))

let admin: { id: string; email: string } | null = null
vi.mock("@/lib/admin/access", () => ({ getAdmin: async () => admin }))

type Call = { table: string; patch: Record<string, unknown>; id: string }
const calls: Call[] = []
let report: { id: string; post_id: string | null; comment_id: string | null; status: string } | null = null
vi.mock("@/lib/journey/db", () => ({
  createJourneyDb: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: report }) }) }),
      update: (patch: Record<string, unknown>) => ({
        eq: async (_column: string, id: string) => {
          calls.push({ table, patch, id })
          return { error: null }
        },
      }),
    }),
  }),
}))

const REPORT = "22222222-2222-4222-8222-222222222222"
const POST = "11111111-1111-4111-8111-111111111111"
const COMMENT = "33333333-3333-4333-8333-333333333333"

function form(decision: string) {
  const fd = new FormData()
  fd.set("locale", "bg")
  fd.set("reportId", REPORT)
  fd.set("decision", decision)
  return fd
}

describe("resolveForumReport", () => {
  beforeEach(() => {
    admin = { id: "a", email: "a@example.test" }
    report = { id: REPORT, post_id: POST, comment_id: null, status: "open" }
    calls.length = 0
  })

  it("does nothing for someone who is not an admin", async () => {
    const { resolveForumReport } = await import("./actions")
    admin = null
    await resolveForumReport(form("accept"))
    expect(calls).toEqual([])
  })

  it("hides the reported post and resolves the report on accept", async () => {
    const { resolveForumReport } = await import("./actions")
    await resolveForumReport(form("accept"))
    expect(calls).toEqual([
      { table: "forum_posts", patch: { status: "hidden" }, id: POST },
      { table: "forum_reports", patch: { status: "resolved" }, id: REPORT },
    ])
  })

  it("hides a reported comment on accept", async () => {
    const { resolveForumReport } = await import("./actions")
    report = { id: REPORT, post_id: null, comment_id: COMMENT, status: "open" }
    await resolveForumReport(form("accept"))
    expect(calls[0]).toEqual({ table: "forum_comments", patch: { status: "hidden" }, id: COMMENT })
  })

  it("only marks the report reviewed on dismiss and leaves the content alone", async () => {
    const { resolveForumReport } = await import("./actions")
    await resolveForumReport(form("dismiss"))
    expect(calls).toEqual([{ table: "forum_reports", patch: { status: "reviewed" }, id: REPORT }])
  })

  it("ignores a report that is already closed", async () => {
    const { resolveForumReport } = await import("./actions")
    report = { id: REPORT, post_id: POST, comment_id: null, status: "resolved" }
    await resolveForumReport(form("accept"))
    expect(calls).toEqual([])
  })
})
