import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/journey/db", () => ({ createJourneyDb: () => null }))

const calls: Array<[string, unknown?]> = []
function builder(rows: unknown[]) {
  const b: Record<string, unknown> = {}
  for (const name of ["select", "eq", "in", "order", "limit"]) {
    b[name] = (...args: unknown[]) => {
      calls.push([name, args])
      return b
    }
  }
  b.maybeSingle = async () => ({ data: null })
  b.then = (resolve: (v: unknown) => void) => resolve({ data: rows, error: null })
  return b
}
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: (table: string) => {
      calls.push(["from", table])
      return builder(
        table === "forum_posts"
          ? [{ id: "a", author_type: "member", category: "feedback", official_topic: null, language: "bg", translation_group_id: null, source_name: null, source_url: null, idea_status: "planned", title: "Идея", body: "x", is_pinned: false, is_locked: false, created_at: "2026-12-24T00:00:00Z" }]
          : [],
      )
    },
  }),
}))

import { loadForum } from "./data"

describe("loadForum", () => {
  it("filters by language in the query and only reads published posts", async () => {
    calls.length = 0
    const { posts } = await loadForum({ language: "de" })
    expect(calls).toContainEqual(["eq", ["language", "de"]])
    expect(calls).toContainEqual(["eq", ["status", "published"]])
    expect(posts[0]?.ideaStatus).toBe("planned")
  })

  it("drops the language filter only for the show-all switch", async () => {
    calls.length = 0
    await loadForum({ language: "bg", all: true })
    expect(calls.some(([n, a]) => n === "eq" && (a as unknown[])[0] === "language")).toBe(false)
  })
})

describe("loadForum own flag", () => {
  it("marks only the signed-in member's own post and comment", async () => {
    vi.resetModules()
    const own = (rows: unknown[]) => { const b: Record<string, unknown> = {}; for (const n of ["select", "eq", "in"]) b[n] = () => b; b.then = (r: (v: unknown) => void) => r({ data: rows }); return b }
    vi.doMock("@/lib/journey/db", () => ({ createJourneyDb: () => ({ from: (t: string) => own(t === "forum_posts" ? [{ id: "a" }] : [{ id: "c1" }]) }) }))
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "me" } } }) },
        from: (table: string) => builder(
          table === "forum_posts"
            ? [
                { id: "a", author_type: "member", category: "community", official_topic: null, language: "bg", translation_group_id: null, source_name: null, source_url: null, idea_status: null, title: "Моят", body: "x", is_pinned: false, is_locked: false, created_at: "2026-12-24T00:00:00Z" },
                { id: "b", author_type: "member", category: "community", official_topic: null, language: "bg", translation_group_id: null, source_name: null, source_url: null, idea_status: null, title: "Чужд", body: "y", is_pinned: false, is_locked: false, created_at: "2026-12-24T00:00:00Z" },
              ]
            : table === "forum_comments"
              ? [{ id: "c1", post_id: "a", body: "мой", created_at: "2026-12-24T00:00:00Z" }, { id: "c2", post_id: "a", body: "чужд", created_at: "2026-12-24T00:00:00Z" }]
              : [],
        ),
      }),
    }))
    const { loadForum: load } = await import("./data")
    const { posts, comments } = await load({ language: "bg" })
    expect(posts.map((p) => [p.id, p.own])).toEqual([["a", true], ["b", false]])
    expect(comments.map((c) => [c.id, c.own])).toEqual([["c1", true], ["c2", false]])
  })
})
