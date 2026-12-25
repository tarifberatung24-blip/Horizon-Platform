import { beforeEach, describe, expect, it, vi } from "vitest"
import { CHECKLIST_ORDER, initialChecklistState, renderChecklist, summarizeChecklist, WORKER_LANGUAGES, type ChecklistItemState } from "@/lib/welcome-desk/checklist"
import { inviteExpiresAt, isStoredInviteExpired } from "@/lib/welcome-desk/invite"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/admin/access", () => ({ getAdmin: async () => null }))
vi.mock("@/lib/admin/audit", () => ({ recordAdminAudit: vi.fn() }))
vi.mock("@/lib/journey/db", () => ({ createJourneyDb: () => null }))

let user: { id: string } | null = null
let insertError: { message: string } | null = null
const inserted: Array<{ table: string; row: Record<string, unknown> }> = []
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: (table: string) => ({ insert: async (row: Record<string, unknown>) => { inserted.push({ table, row }); return { error: insertError } } }),
  }),
}))

describe("Welcome Desk, three invented workers from invite to finished checklist", () => {
  const workers = [
    { language: "bg" as const, name: "Иван" },
    { language: "ro" as const, name: "Andrei" },
    { language: "de" as const, name: "Mia" },
  ]
  for (const worker of workers) {
    it(`${worker.name} (${worker.language}) starts at 0%, is walked step by step and ends at 100%`, () => {
      let items: ChecklistItemState[] = initialChecklistState()
      expect(summarizeChecklist(items)).toMatchObject({ done: 0, percent: 0, complete: false })
      const seen: string[] = []
      for (let guard = 0; guard < CHECKLIST_ORDER.length + 2; guard++) {
        const progress = summarizeChecklist(items)
        if (progress.complete) break
        seen.push(progress.nextStep as string)
        items = items.map((item) => (item.key === progress.nextStep ? { ...item, status: "done" as const } : item))
      }
      const end = summarizeChecklist(items)
      expect(end).toMatchObject({ percent: 100, complete: true, nextStep: null })
      // The optional step is skipped by default, every other step was offered once, in order.
      expect(new Set(seen).size).toBe(seen.length)
      expect(seen).toEqual(CHECKLIST_ORDER.filter((key) => key !== "arbeitserlaubnis"))
      // The worker sees every step in their own language, nothing empty.
      const view = renderChecklist(items, worker.language)
      expect(view).toHaveLength(CHECKLIST_ORDER.length)
      for (const step of view) expect(step.label.trim().length > 0 && step.explain.trim().length > 0).toBe(true)
    })
  }

  it("a blocked step is counted and stays the next step; all three languages are offered", () => {
    const items = initialChecklistState().map((i, n) => (n === 0 ? { ...i, status: "blocked" as const, note: "Dokument fehlt" } : i))
    const p = summarizeChecklist(items)
    expect(p.blocked).toBe(1)
    expect(p.nextStep).toBe(CHECKLIST_ORDER[0])
    expect([...WORKER_LANGUAGES]).toEqual(["bg", "ro", "de"])
  })

  it("an invite link lives a fixed time and a revoked one is dead at once", () => {
    const issued = "2026-12-25T10:00:00.000Z"
    const expires = inviteExpiresAt(issued)
    expect(Date.parse(expires)).toBeGreaterThan(Date.parse(issued))
    expect(isStoredInviteExpired({ issued_at: issued, expires_at: expires }, Date.parse(issued) + 1000)).toBe(false)
    expect(isStoredInviteExpired({ issued_at: issued, expires_at: expires }, Date.parse(expires) + 1)).toBe(true)
    expect(isStoredInviteExpired({ issued_at: issued, expires_at: new Date(Date.parse(issued) + 500).toISOString() }, Date.parse(issued) + 1000)).toBe(true)
  })
})

function postForm(locale: string, title: string, body: string, category = "community") {
  const fd = new FormData()
  fd.set("locale", locale); fd.set("category", category); fd.set("title", title); fd.set("body", body)
  return fd
}
function commentForm(locale: string, body: string) {
  const fd = new FormData()
  fd.set("locale", locale); fd.set("postId", "11111111-1111-4111-8111-111111111111"); fd.set("body", body)
  return fd
}
const idle = { ok: false, message: null }

describe("forum, three invented posts and three comments", () => {
  beforeEach(() => { user = { id: "u1" }; insertError = null; inserted.length = 0 })

  it("posts in bg and de are saved with the page language; a stray locale is refused", async () => {
    const { createForumPost } = await import("@/lib/forum/actions")
    expect(await createForumPost(idle, postForm("bg", "Как се подава Kindergeld?", "Кой документ ми трябва първо?"))).toEqual({ ok: true, message: "POSTED" })
    expect(await createForumPost(idle, postForm("de", "Steuer-ID verloren", "Wo bekomme ich eine neue?"))).toEqual({ ok: true, message: "POSTED" })
    expect(inserted.map((i) => i.row.language)).toEqual(["bg", "de"])
    expect(inserted.every((i) => i.table === "forum_posts" && i.row.status === "published" && i.row.author_id === "u1")).toBe(true)
    expect(await createForumPost(idle, postForm("xx", "Hallo Welt", "Text"))).toEqual({ ok: false, message: "INVALID_POST" })
  })

  it("too short title, empty body, signed out and a database refusal are each told apart", async () => {
    const { createForumPost } = await import("@/lib/forum/actions")
    expect((await createForumPost(idle, postForm("bg", "ab", "текст"))).message).toBe("INVALID_POST")
    expect((await createForumPost(idle, postForm("bg", "Добър въпрос", "   "))).message).toBe("INVALID_POST")
    user = null
    expect((await createForumPost(idle, postForm("bg", "Добър въпрос", "текст"))).message).toBe("UNAUTHORIZED")
    user = { id: "u1" }; insertError = { message: "rls" }
    expect((await createForumPost(idle, postForm("bg", "Добър въпрос", "текст"))).message).toBe("POST_FAILED")
  })

  it("comments: saved, empty refused, refused by the database reported", async () => {
    const { createForumComment } = await import("@/lib/forum/actions")
    expect(await createForumComment(idle, commentForm("bg", "Благодаря, помогна ми!"))).toEqual({ ok: true, message: "COMMENTED" })
    expect(await createForumComment(idle, commentForm("de", "Danke, das hilft."))).toEqual({ ok: true, message: "COMMENTED" })
    expect((await createForumComment(idle, commentForm("bg", "  "))).message).toBe("INVALID_COMMENT")
    insertError = { message: "rls" }
    expect((await createForumComment(idle, commentForm("bg", "Текст"))).message).toBe("COMMENT_FAILED")
  })
})
