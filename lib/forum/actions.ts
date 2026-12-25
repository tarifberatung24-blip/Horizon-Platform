"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { getAdmin } from "@/lib/admin/access"
import { recordAdminAudit } from "@/lib/admin/audit"
import { createJourneyDb } from "@/lib/journey/db"
import { isLocale, locales } from "@/lib/i18n/dictionaries"
import { createClient } from "@/lib/supabase/server"
import {
  forumAnnouncementSchema,
  forumCommentSchema,
  forumPostSchema,
  forumReportSchema,
  isForumLanguage,
} from "./contract"
import { forumIdeaStatuses } from "./contract"

export type ForumActionState = { message: string | null; ok: boolean }

const uuidSchema = z.string().uuid()

function forumPath(locale: FormDataEntryValue | null): string | null {
  return typeof locale === "string" && isLocale(locale) ? `/${locale}/forum` : null
}

async function currentUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return { supabase, user }
}

export async function createForumPost(
  _previous: ForumActionState,
  formData: FormData,
): Promise<ForumActionState> {
  const path = forumPath(formData.get("locale"))
  const parsed = forumPostSchema.safeParse({
    category: formData.get("category"),
    title: formData.get("title"),
    body: formData.get("body"),
  })
  if (!path || !parsed.success) return { ok: false, message: "INVALID_POST" }

  const { supabase, user } = await currentUser()
  if (!user) return { ok: false, message: "UNAUTHORIZED" }
  const { error } = await supabase.from("forum_posts").insert({
    author_id: user.id,
    author_type: "member",
    category: parsed.data.category,
    official_topic: null,
    // The language is the page the member is writing on; there is no language field to fill in.
    language: path.slice(1, 3),
    title: parsed.data.title,
    body: parsed.data.body,
    status: "published",
    is_pinned: false,
    is_locked: false,
  })
  if (error) return { ok: false, message: "POST_FAILED" }

  revalidatePath(path)
  return { ok: true, message: "POSTED" }
}

export async function createForumComment(
  _previous: ForumActionState,
  formData: FormData,
): Promise<ForumActionState> {
  const path = forumPath(formData.get("locale"))
  const parsed = forumCommentSchema.safeParse({ postId: formData.get("postId"), body: formData.get("body") })
  if (!path || !parsed.success) return { ok: false, message: "INVALID_COMMENT" }

  const { supabase, user } = await currentUser()
  if (!user) return { ok: false, message: "UNAUTHORIZED" }
  const { error } = await supabase.from("forum_comments").insert({
    post_id: parsed.data.postId,
    author_id: user.id,
    body: parsed.data.body,
    status: "published",
  })
  if (error) return { ok: false, message: "COMMENT_FAILED" }
  revalidatePath(path)
  return { ok: true, message: "COMMENTED" }
}

/**
 * A member deletes their own post or comment. Row-level security lets only the author delete, so the
 * query must not filter on `author_id`: members have no column privilege on it and the filter would fail.
 */
async function deleteOwn(table: "forum_posts" | "forum_comments", formData: FormData): Promise<ForumActionState> {
  const path = forumPath(formData.get("locale"))
  const id = uuidSchema.safeParse(formData.get("id"))
  if (!path || !id.success) return { ok: false, message: "INVALID_DELETE" }
  const { supabase, user } = await currentUser()
  if (!user) return { ok: false, message: "UNAUTHORIZED" }
  const { data, error } = await supabase.from(table).delete().eq("id", id.data).select("id")
  if (error || !data || data.length === 0) return { ok: false, message: "DELETE_FAILED" }
  revalidatePath(path)
  return { ok: true, message: "DELETED" }
}

export async function deleteForumPost(_previous: ForumActionState, formData: FormData): Promise<ForumActionState> {
  return deleteOwn("forum_posts", formData)
}

export async function deleteForumComment(_previous: ForumActionState, formData: FormData): Promise<ForumActionState> {
  return deleteOwn("forum_comments", formData)
}

export async function toggleForumReaction(formData: FormData) {
  const path = forumPath(formData.get("locale"))
  const postId = uuidSchema.safeParse(formData.get("postId"))
  if (!path || !postId.success) return

  const { supabase, user } = await currentUser()
  if (!user) return
  const { data: existing, error: readError } = await supabase
    .from("forum_post_reactions")
    .select("post_id")
    .eq("post_id", postId.data)
    .maybeSingle()
  if (readError) return

  const result = existing
    ? await supabase.from("forum_post_reactions").delete().eq("post_id", postId.data)
    : await supabase.from("forum_post_reactions").insert({ post_id: postId.data, user_id: user.id, reaction: "helpful" })
  if (!result.error) revalidatePath(path)
}

export async function reportForumContent(
  _previous: ForumActionState,
  formData: FormData,
): Promise<ForumActionState> {
  const path = forumPath(formData.get("locale"))
  const parsed = forumReportSchema.safeParse({
    targetType: formData.get("targetType"),
    targetId: formData.get("targetId"),
    reason: formData.get("reason"),
  })
  if (!path || !parsed.success) return { ok: false, message: "INVALID_REPORT" }

  const { supabase, user } = await currentUser()
  if (!user) return { ok: false, message: "UNAUTHORIZED" }
  const { error } = await supabase.from("forum_reports").insert({
    reporter_id: user.id,
    post_id: parsed.data.targetType === "post" ? parsed.data.targetId : null,
    comment_id: parsed.data.targetType === "comment" ? parsed.data.targetId : null,
    reason: parsed.data.reason,
    status: "open",
  })
  if (error) return { ok: false, message: "REPORT_FAILED" }
  revalidatePath(path)
  return { ok: true, message: "REPORTED" }
}

function optionalText(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

export async function createForumAnnouncement(
  _previous: ForumActionState,
  formData: FormData,
): Promise<ForumActionState> {
  const path = forumPath(formData.get("locale"))
  const altLanguage = optionalText(formData.get("altLanguage"))
  const parsed = forumAnnouncementSchema.safeParse({
    topic: formData.get("topic"),
    title: formData.get("title"),
    body: formData.get("body"),
    pinned: formData.get("pinned") === "on",
    language: optionalText(formData.get("language")) ?? path?.slice(1, 3),
    sourceName: optionalText(formData.get("sourceName")),
    sourceUrl: optionalText(formData.get("sourceUrl")),
    saveAsDraft: formData.get("saveAsDraft") === "on",
    translation: altLanguage
      ? { language: altLanguage, title: formData.get("altTitle"), body: formData.get("altBody") }
      : undefined,
  })
  if (!path || !parsed.success) return { ok: false, message: "INVALID_POST" }
  const input = parsed.data
  const language = input.language ?? path.slice(1, 3)
  if (!isForumLanguage(language) || input.translation?.language === language) return { ok: false, message: "INVALID_POST" }
  if ((input.sourceName && !input.sourceUrl) || (!input.sourceName && input.sourceUrl)) return { ok: false, message: "INVALID_POST" }

  const admin = await getAdmin()
  const db = createJourneyDb()
  if (!admin || !db) return { ok: false, message: "UNAUTHORIZED" }

  const groupId = input.translation ? randomUUID() : null
  const base = {
    author_id: admin.id,
    author_type: "official",
    category: "announcement",
    official_topic: input.topic,
    source_name: input.sourceName ?? null,
    source_url: input.sourceUrl ?? null,
    translation_group_id: groupId,
    is_locked: false,
  }
  const { error } = await db.from("forum_posts").insert({
    ...base,
    language,
    title: input.title,
    body: input.body,
    status: input.saveAsDraft ? "draft" : "published",
    is_pinned: input.pinned,
  })
  if (error) return { ok: false, message: "POST_FAILED" }

  if (input.translation) {
    // The other version is always a draft: the editor reviews and publishes it on its own.
    const { error: altError } = await db.from("forum_posts").insert({
      ...base,
      language: input.translation.language,
      title: input.translation.title,
      body: input.translation.body,
      status: "draft",
      is_pinned: false,
    })
    if (altError) return { ok: false, message: "POST_FAILED" }
  }
  revalidatePath(path)
  revalidatePath(`/${path.slice(1, 3)}/admin/forum`)
  return { ok: true, message: input.saveAsDraft || input.translation ? "DRAFTED" : "POSTED" }
}

/** Publish or delete an official draft (news from the API, or a second language version). */
export async function reviewForumDraft(formData: FormData) {
  const locale = formData.get("locale")
  const postId = uuidSchema.safeParse(formData.get("postId"))
  const decision = formData.get("decision")
  if (typeof locale !== "string" || !isLocale(locale) || !postId.success) return
  if (decision !== "publish" && decision !== "delete") return

  const admin = await getAdmin()
  const db = createJourneyDb()
  if (!admin || !db) return
  const result =
    decision === "publish"
      ? await db.from("forum_posts").update({ status: "published", created_at: new Date().toISOString() }).eq("id", postId.data).eq("status", "draft")
      : await db.from("forum_posts").delete().eq("id", postId.data).eq("status", "draft")
  if (!result.error) {
    await recordAdminAudit(db, admin, decision === "publish" ? "admin.publish_forum_draft" : "admin.delete_forum_draft", { postId: postId.data })
    for (const target of locales) revalidatePath(`/${target}/forum`)
    revalidatePath(`/${locale}/admin/forum`)
  }
}

/** Owner sets "planned" / "done" on an idea, or clears it with an empty value. */
export async function setForumIdeaStatus(formData: FormData) {
  const locale = formData.get("locale")
  const postId = uuidSchema.safeParse(formData.get("postId"))
  const raw = formData.get("ideaStatus")
  const status = raw === "" ? null : (forumIdeaStatuses as readonly unknown[]).includes(raw) ? (raw as string) : undefined
  if (typeof locale !== "string" || !isLocale(locale) || !postId.success || status === undefined) return

  const admin = await getAdmin()
  const db = createJourneyDb()
  if (!admin || !db) return
  const { error } = await db.from("forum_posts").update({ idea_status: status }).eq("id", postId.data).eq("category", "feedback")
  if (!error) {
    await recordAdminAudit(db, admin, "admin.set_forum_idea_status", { postId: postId.data, status })
    for (const target of locales) revalidatePath(`/${target}/forum`)
    revalidatePath(`/${locale}/admin/forum`)
  }
}

/**
 * Close an open report. "accept" hides the reported post or comment and marks the report
 * resolved; "dismiss" leaves the content visible and marks it reviewed.
 */
export async function resolveForumReport(formData: FormData) {
  const locale = formData.get("locale")
  const reportId = uuidSchema.safeParse(formData.get("reportId"))
  const decision = formData.get("decision")
  if (typeof locale !== "string" || !isLocale(locale) || !reportId.success) return
  if (decision !== "accept" && decision !== "dismiss") return

  const admin = await getAdmin()
  const db = createJourneyDb()
  if (!admin || !db) return
  const { data: report } = await db.from("forum_reports").select("id,post_id,comment_id,status").eq("id", reportId.data).maybeSingle()
  if (!report || report.status !== "open") return

  if (decision === "accept") {
    const hidden = report.post_id
      ? await db.from("forum_posts").update({ status: "hidden" }).eq("id", report.post_id)
      : await db.from("forum_comments").update({ status: "hidden" }).eq("id", report.comment_id)
    if (hidden.error) return
  }
  const { error } = await db
    .from("forum_reports")
    .update({ status: decision === "accept" ? "resolved" : "reviewed" })
    .eq("id", reportId.data)
  if (!error) {
    await recordAdminAudit(db, admin, "admin.resolve_forum_report", { reportId: reportId.data, decision })
    for (const target of locales) revalidatePath(`/${target}/forum`)
    revalidatePath(`/${locale}/admin/forum`)
  }
}

export async function moderateForumPost(formData: FormData) {
  const locale = formData.get("locale")
  const postId = uuidSchema.safeParse(formData.get("postId"))
  const status = formData.get("status")
  const locked = formData.get("locked")
  if (typeof locale !== "string" || !isLocale(locale) || !postId.success) return
  if (status !== "published" && status !== "hidden") return
  if (locked !== "true" && locked !== "false") return

  const admin = await getAdmin()
  const db = createJourneyDb()
  if (!admin || !db) return
  const { error } = await db
    .from("forum_posts")
    .update({ status, is_locked: locked === "true" })
    .eq("id", postId.data)
  if (!error) {
    // Moderation is a write on customer-visible content, so it is recorded the same
    // way an admin read is. The metadata carries the target and the new state only.
    await recordAdminAudit(db, admin, "admin.moderate_forum_post", {
      postId: postId.data,
      status,
      locked: locked === "true",
    })
    revalidatePath(`/${locale}/forum`)
    revalidatePath(`/${locale}/admin/forum`)
  }
}
