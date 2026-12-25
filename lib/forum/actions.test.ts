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

describe("deleting one's own post or comment", () => {
  function run(userId: string | null) {
    const calls: Array<{ table: string; filters: Array<[string, unknown]> }> = []
    vi.resetModules()
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
        from: (table: string) => {
          const call = { table, filters: [] as Array<[string, unknown]> }
          calls.push(call)
          const chain = {
            delete: () => chain,
            eq: (column: string, value: unknown) => { call.filters.push([column, value]); return call.filters.length >= 2 ? Promise.resolve({ error: null }) : chain },
          }
          return chain
        },
      }),
    }))
    return calls
  }
  const id = "22222222-2222-4222-8222-222222222222"
  const data = (value = id, locale = "bg") => { const fd = new FormData(); fd.set("locale", locale); fd.set("id", value); return fd }

  it("deletes a post and a comment only with the member's own id as author", async () => {
    const calls = run("me")
    const { deleteForumPost, deleteForumComment } = await import("./actions")
    await deleteForumPost(data())
    await deleteForumComment(data())
    expect(calls.map((c) => c.table)).toEqual(["forum_posts", "forum_comments"])
    for (const call of calls) expect(call.filters).toEqual([["id", id], ["author_id", "me"]])
  })

  it("does nothing for a signed-out person or an invalid id", async () => {
    let calls = run(null)
    let actions = await import("./actions")
    await actions.deleteForumPost(data())
    expect(calls).toHaveLength(0)
    calls = run("me")
    actions = await import("./actions")
    await actions.deleteForumComment(data("not-an-id"))
    await actions.deleteForumPost(data(id, "xx"))
    expect(calls).toHaveLength(0)
  })
})
