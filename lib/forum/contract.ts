import { z } from "zod"

import type { Locale } from "@/lib/i18n/dictionaries"

export const forumMemberCategories = ["community", "feedback"] as const
export const forumOfficialTopics = ["platform", "law", "promotion", "innovation", "news"] as const

/**
 * Languages the forum is split by. The database only checks the two-letter shape, so a new
 * language (ro, pl, en, ru) is enabled here and in the message files, with no migration.
 */
export const forumLanguages = ["bg", "de"] as const satisfies readonly Locale[]
export type ForumLanguage = (typeof forumLanguages)[number]

export function isForumLanguage(value: unknown): value is ForumLanguage {
  return typeof value === "string" && (forumLanguages as readonly string[]).includes(value)
}

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "http(s) only")

export const forumIdeaStatuses = ["planned", "done"] as const
export type ForumIdeaStatus = (typeof forumIdeaStatuses)[number]

export type ForumMemberCategory = (typeof forumMemberCategories)[number]
export type ForumOfficialTopic = (typeof forumOfficialTopics)[number]

const cleanText = (value: string) => value.trim().replace(/\r\n/g, "\n")

export const forumPostSchema = z.object({
  category: z.enum(forumMemberCategories),
  title: z.string().transform(cleanText).pipe(z.string().min(3).max(140)),
  body: z.string().transform(cleanText).pipe(z.string().min(1).max(5000)),
})

export const forumCommentSchema = z.object({
  postId: z.string().uuid(),
  body: z.string().transform(cleanText).pipe(z.string().min(1).max(4000)),
})

export const forumReportSchema = z.object({
  targetType: z.enum(["post", "comment"]),
  targetId: z.string().uuid(),
  reason: z.string().transform(cleanText).pipe(z.string().min(3).max(500)),
})

const title = z.string().transform(cleanText).pipe(z.string().min(3).max(140))
const body = z.string().transform(cleanText).pipe(z.string().min(1).max(5000))
const sourceName = z.string().transform(cleanText).pipe(z.string().min(1).max(200))

export const forumAnnouncementSchema = z.object({
  topic: z.enum(forumOfficialTopics),
  title,
  body,
  pinned: z.boolean(),
  language: z.enum(forumLanguages).optional(),
  sourceName: sourceName.optional(),
  sourceUrl: httpUrl.optional(),
  saveAsDraft: z.boolean().optional(),
  /** Optional second version in another language, always created as a draft. */
  translation: z
    .object({ language: z.enum(forumLanguages), title, body })
    .optional(),
})

/** Body of POST /api/forum/news (external editor). Always lands as a draft. */
export const forumNewsApiSchema = z.object({
  language: z.enum(forumLanguages),
  title,
  body: z.string().transform(cleanText).pipe(z.string().min(1).max(3000)),
  source_name: sourceName,
  source_url: httpUrl,
  translation_group_id: z.string().uuid().optional(),
})

export type ForumPost = {
  id: string
  authorType: "member" | "official"
  category: "community" | "feedback" | "announcement"
  officialTopic: ForumOfficialTopic | null
  language: string
  ideaStatus: ForumIdeaStatus | null
  sourceName: string | null
  sourceUrl: string | null
  /** Published versions of the same post in other languages. */
  otherVersions: Array<{ id: string; language: string }>
  title: string
  body: string
  isPinned: boolean
  isLocked: boolean
  createdAt: string
  commentCount: number
  helpfulCount: number
  reacted: boolean
  /** True when the signed-in member wrote this post (only then the delete button shows). */
  own: boolean
}

export type ForumComment = {
  id: string
  postId: string
  body: string
  createdAt: string
  /** True when the signed-in member wrote this comment. */
  own: boolean
}
