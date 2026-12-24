import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import {
  forumLanguages,
  forumNewsApiSchema,
  forumOfficialTopics,
  isForumLanguage,
  forumAnnouncementSchema,
  forumCommentSchema,
  forumPostSchema,
  forumReportSchema,
} from "./contract"

const sql = readFileSync("supabase/migrations/20261019100000_forum.sql", "utf8").toLowerCase()
const newsSql = readFileSync("supabase/migrations/20261224160000_forum_languages_news.sql", "utf8").toLowerCase()
const indexSql = readFileSync(
  "supabase/migrations/20261020194930_forum_fk_covering_indexes.sql",
  "utf8",
).toLowerCase()

describe("forum input contract", () => {
  it("accepts only member discussion and feedback posts", () => {
    expect(forumPostSchema.safeParse({ category: "community", title: "Полезен въпрос", body: "Това е безопасен тест." }).success).toBe(true)
    expect(forumPostSchema.safeParse({ category: "announcement", title: "Не", body: "Тест" }).success).toBe(false)
  })

  it("keeps text bounds and trims user input", () => {
    const parsed = forumPostSchema.parse({ category: "feedback", title: "  Добра идея  ", body: "  Текст  " })
    expect(parsed.title).toBe("Добра идея")
    expect(parsed.body).toBe("Текст")
    expect(forumCommentSchema.safeParse({ postId: "not-a-uuid", body: "Тест" }).success).toBe(false)
  })

  it("requires a precise report target and a reason", () => {
    expect(forumReportSchema.safeParse({ targetType: "post", targetId: "83b58f63-9c7c-4b18-8daa-dd886c7bc57d", reason: "Не е по темата" }).success).toBe(true)
    expect(forumReportSchema.safeParse({ targetType: "post", targetId: "83b58f63-9c7c-4b18-8daa-dd886c7bc57d", reason: "x" }).success).toBe(false)
  })

  it("reserves official notices for explicit admin topics", () => {
    expect(forumAnnouncementSchema.safeParse({ topic: "law", title: "Нова информация", body: "Проверена информация", pinned: false }).success).toBe(true)
    expect(forumAnnouncementSchema.safeParse({ topic: "unknown", title: "Нова информация", body: "Проверена информация", pinned: false }).success).toBe(false)
  })
})

describe("forum database contract", () => {
  it("creates all four public tables with RLS", () => {
    for (const table of ["forum_posts", "forum_comments", "forum_post_reactions", "forum_reports"]) {
      expect(sql).toContain(`create table if not exists public.${table}`)
      expect(sql).toContain(`alter table public.${table} enable row level security`)
      expect(sql).toContain(`revoke all on table public.${table} from anon, authenticated`)
    }
  })

  it("keeps author and reaction member identifiers out of authenticated reads", () => {
    expect(sql).toContain("grant select (id, author_type, category, official_topic, title, body, status, is_pinned, is_locked, created_at)")
    expect(sql).not.toContain("grant select on table public.forum_posts to authenticated")
    expect(sql).toContain("grant select (post_id, reaction) on public.forum_post_reactions to authenticated")
  })

  it("enforces authorship and prevents member-created official notices", () => {
    expect(sql).toContain("and author_type = 'member'")
    expect(sql).toContain("and category in ('community', 'feedback')")
    expect(sql).toContain("forum_posts_author_category_check")
    expect(sql).toContain("forum_reports_one_target_check")
  })

  it("covers every forum foreign-key column used from the referenced side", () => {
    for (const index of [
      "forum_comments_author_id_idx",
      "forum_post_reactions_user_id_idx",
      "forum_posts_author_id_idx",
      "forum_reports_comment_id_idx",
      "forum_reports_post_id_idx",
    ]) {
      expect(indexSql).toContain(`create index if not exists ${index}`)
    }
  })
})

describe("forum languages, news and ideas", () => {
  it("offers news as an official topic and only bg/de as languages for now", () => {
    expect(forumOfficialTopics).toContain("news")
    expect([...forumLanguages]).toEqual(["bg", "de"])
    expect(isForumLanguage("ro")).toBe(false)
  })

  it("accepts a news draft with a source and rejects bad input", () => {
    const ok = { language: "de", title: "Neue Frist", body: "Kurze Zusammenfassung", source_name: "BMF", source_url: "https://www.bundesfinanzministerium.de/x" }
    expect(forumNewsApiSchema.safeParse(ok).success).toBe(true)
    expect(forumNewsApiSchema.safeParse({ ...ok, language: "fr" }).success).toBe(false)
    expect(forumNewsApiSchema.safeParse({ ...ok, source_url: "javascript:alert(1)" }).success).toBe(false)
    expect(forumNewsApiSchema.safeParse({ ...ok, source_url: undefined }).success).toBe(false)
    expect(forumNewsApiSchema.safeParse({ ...ok, translation_group_id: "nope" }).success).toBe(false)
  })

  it("lets the editor add a second language version and a source", () => {
    const parsed = forumAnnouncementSchema.safeParse({
      topic: "news", title: "Новина", body: "Текст", pinned: false, language: "bg",
      sourceName: "BAMF", sourceUrl: "https://www.bamf.de", translation: { language: "de", title: "Nachricht", body: "Text" },
    })
    expect(parsed.success).toBe(true)
  })

  it("migration is additive, keeps old posts as bg and never exposes drafts to members", () => {
    expect(newsSql).toContain("add column if not exists language text not null default 'bg'")
    expect(newsSql).toContain("'draft'")
    expect(newsSql).toContain("'news'")
    expect(newsSql).toContain("status = 'published' or ((select auth.uid()) = author_id and status = 'hidden')")
    expect(newsSql).toContain("forum_posts_translation_language_idx")
    expect(newsSql).toContain("forum_posts_language_feed_idx")
    expect(newsSql).not.toMatch(/drop table|truncate|delete from/)
    expect(newsSql).not.toContain("grant insert (source_name")
    expect(newsSql).not.toContain("grant insert (idea_status")
  })
})
