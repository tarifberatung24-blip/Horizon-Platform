import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/admin/access", () => ({ getAdmin: async () => null }))
vi.mock("@/lib/admin/audit", () => ({ recordAdminAudit: vi.fn() }))
vi.mock("@/lib/journey/db", () => ({ createJourneyDb: () => null }))

let user: { id: string } | null = null
let insertError: { message: string } | null = null
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => ({ insert: async () => ({ error: insertError }) }),
  }),
}))

function form(): FormData {
  const fd = new FormData()
  fd.set("locale", "bg")
  fd.set("postId", "11111111-1111-4111-8111-111111111111")
  fd.set("body", "Здравей, това е коментар")
  return fd
}

describe("createForumComment", () => {
  beforeEach(() => { user = null; insertError = null })

  it("tells a signed-out person instead of failing silently", async () => {
    const { createForumComment } = await import("./actions")
    expect(await createForumComment({ ok: false, message: null }, form())).toEqual({ ok: false, message: "UNAUTHORIZED" })
  })

  it("reports a rejected insert and confirms a saved comment", async () => {
    const { createForumComment } = await import("./actions")
    user = { id: "u" }
    insertError = { message: "rls" }
    expect(await createForumComment({ ok: false, message: null }, form())).toEqual({ ok: false, message: "COMMENT_FAILED" })
    insertError = null
    expect(await createForumComment({ ok: false, message: null }, form())).toEqual({ ok: true, message: "COMMENTED" })
  })
})

describe("createForumPost", () => {
  it("stores the language of the page the member writes on", async () => {
    vi.resetModules()
    const inserted: Array<Record<string, unknown>> = []
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
        from: () => ({ insert: async (row: Record<string, unknown>) => { inserted.push(row); return { error: null } } }),
      }),
    }))
    const { createForumPost } = await import("./actions")
    const fd = new FormData()
    fd.set("locale", "de")
    fd.set("category", "feedback")
    fd.set("title", "Idee für HORIZON")
    fd.set("body", "Bitte eine Erinnerung hinzufügen")
    expect(await createForumPost({ ok: false, message: null }, fd)).toEqual({ ok: true, message: "POSTED" })
    expect(inserted[0]).toMatchObject({ language: "de", category: "feedback", status: "published" })
    vi.doUnmock("@/lib/supabase/server")
  })
})
