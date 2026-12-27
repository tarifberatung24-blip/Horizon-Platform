import "server-only"

import { createClient } from "@/lib/supabase/server"
import { createJourneyDb } from "@/lib/journey/db"
import {
  forumIdeaStatuses,
  forumOfficialTopics,
  type ForumComment,
  type ForumIdeaStatus,
  type ForumOfficialTopic,
  type ForumPost,
} from "./contract"

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POST_COLUMNS =
  "id,author_type,category,official_topic,language,translation_group_id,source_name,source_url,idea_status,title,body,is_pinned,is_locked,created_at"

type DbPost = {
  id: string
  author_type: "member" | "official"
  category: "community" | "feedback" | "announcement"
  official_topic: string | null
  language: string
  translation_group_id: string | null
  source_name: string | null
  source_url: string | null
  idea_status: string | null
  title: string
  body: string
  is_pinned: boolean
  is_locked: boolean
  created_at: string
}

type DbComment = {
  id: string
  post_id: string
  body: string
  created_at: string
}

function isOfficialTopic(value: string | null): value is ForumOfficialTopic {
  return value !== null && (forumOfficialTopics as readonly string[]).includes(value)
}

/**
 * Returns only safe forum presentation data. The database never grants the member-facing client
 * access to `author_id` / `user_id`, and this mapping maintains that boundary at the RSC layer.
 */
export type ForumQuery = {
  /** Language of the page. The feed is filtered here, in the data layer, not only in the UI. */
  language: string
  /** Also list posts written in other languages (they are labelled in the UI). */
  all?: boolean
  /** "ideas" lists the feedback category, most supported first. */
  view?: "ideas"
  /** A direct link to one post: shown first even when it is in another language. */
  focusPostId?: string | null
}

function isIdeaStatus(value: string | null): value is ForumIdeaStatus {
  return value !== null && (forumIdeaStatuses as readonly string[]).includes(value)
}

export async function loadForum(query: ForumQuery): Promise<{ posts: ForumPost[]; comments: ForumComment[] }> {
  const supabase = await createClient()
  let feed = supabase.from("forum_posts").select(POST_COLUMNS).eq("status", "published")
  if (!query.all) feed = feed.eq("language", query.language)
  if (query.view === "ideas") feed = feed.eq("category", "feedback")
  const { data: postsData, error: postsError } = await feed
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100)
  if (postsError) return { posts: [], comments: [] }

  let postRows = (postsData ?? []) as DbPost[]
  const focusId = query.focusPostId && uuidPattern.test(query.focusPostId) ? query.focusPostId : null
  if (focusId && !postRows.some((post) => post.id === focusId)) {
    const { data: focused } = await supabase
      .from("forum_posts")
      .select(POST_COLUMNS)
      .eq("status", "published")
      .eq("id", focusId)
      .maybeSingle()
    if (focused) postRows = [focused as DbPost, ...postRows]
  } else if (focusId) {
    postRows = [...postRows.filter((post) => post.id === focusId), ...postRows.filter((post) => post.id !== focusId)]
  }
  if (!postRows.length) return { posts: [], comments: [] }

  const groupIds = [...new Set(postRows.map((post) => post.translation_group_id).filter((id): id is string => !!id))]
  const siblings = new Map<string, Array<{ id: string; language: string }>>()
  if (groupIds.length) {
    const { data: siblingRows } = await supabase
      .from("forum_posts")
      .select("id,language,translation_group_id")
      .eq("status", "published")
      .in("translation_group_id", groupIds)
    for (const row of (siblingRows ?? []) as Array<{ id: string; language: string; translation_group_id: string }>) {
      siblings.set(row.translation_group_id, [...(siblings.get(row.translation_group_id) ?? []), { id: row.id, language: row.language }])
    }
  }
  const postIds = postRows.map((post) => post.id)

  const [{ data: commentsData }, { data: mineData }, reactionResult, own] = await Promise.all([
    supabase
      .from("forum_comments")
      .select("id,post_id,body,created_at")
      .in("post_id", postIds)
      .eq("status", "published")
      .order("created_at", { ascending: true })
      .limit(500),
    supabase
      .from("forum_post_reactions")
      .select("post_id")
      .in("post_id", postIds),
    loadReactionCounts(postIds),
    loadOwnIds(supabase, postIds),
  ])

  const comments = ((commentsData ?? []) as DbComment[]).map((comment) => ({
    id: comment.id,
    postId: comment.post_id,
    body: comment.body,
    createdAt: comment.created_at,
    own: own.comments.has(comment.id),
  }))
  const commentCounts = new Map<string, number>()
  for (const comment of comments) {
    commentCounts.set(comment.postId, (commentCounts.get(comment.postId) ?? 0) + 1)
  }
  const mine = new Set(((mineData ?? []) as Array<{ post_id: string }>).map((reaction) => reaction.post_id))

  const posts: ForumPost[] = postRows.map((post) => ({
      id: post.id,
      authorType: post.author_type,
      category: post.category,
      officialTopic: isOfficialTopic(post.official_topic) ? post.official_topic : null,
      language: post.language,
      ideaStatus: isIdeaStatus(post.idea_status) ? post.idea_status : null,
      sourceName: post.source_name,
      sourceUrl: post.source_url,
      otherVersions: (post.translation_group_id ? siblings.get(post.translation_group_id) ?? [] : []).filter((v) => v.id !== post.id),
      title: post.title,
      body: post.body,
      isPinned: post.is_pinned,
      isLocked: post.is_locked,
      createdAt: post.created_at,
      commentCount: commentCounts.get(post.id) ?? 0,
      helpfulCount: reactionResult.get(post.id) ?? 0,
      reacted: mine.has(post.id),
      own: own.posts.has(post.id),
  }))
  if (query.view === "ideas") {
    // Most supported ideas first; the focused post (if any) keeps the top place.
    posts.sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId) || b.helpfulCount - a.helpfulCount)
  }
  return { comments, posts }
}

/**
 * Ids of the posts and comments the signed-in member wrote. Authors are never sent to the browser;
 * the server only asks which of the shown rows belong to this member, so the page can offer "delete".
 */
async function loadOwnIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  postIds: readonly string[],
): Promise<{ posts: Set<string>; comments: Set<string> }> {
  const empty = { posts: new Set<string>(), comments: new Set<string>() }
  const { data: { user } } = await supabase.auth.getUser()
  const db = createJourneyDb()
  if (!user || !db || postIds.length === 0) return empty

  const [posts, comments] = await Promise.all([
    db.from("forum_posts").select("id").eq("author_id", user.id).in("id", postIds),
    db.from("forum_comments").select("id").eq("author_id", user.id).in("post_id", postIds),
  ])
  return {
    posts: new Set(((posts.data ?? []) as Array<{ id: string }>).map((row) => row.id)),
    comments: new Set(((comments.data ?? []) as Array<{ id: string }>).map((row) => row.id)),
  }
}

async function loadReactionCounts(postIds: readonly string[]): Promise<Map<string, number>> {
  const db = createJourneyDb()
  if (!db || postIds.length === 0) return new Map()

  const { data, error } = await db
    .from("forum_post_reactions")
    .select("post_id")
    .in("post_id", postIds)
  if (error) return new Map()

  const counts = new Map<string, number>()
  for (const reaction of (data ?? []) as Array<{ post_id: string }>) {
    counts.set(reaction.post_id, (counts.get(reaction.post_id) ?? 0) + 1)
  }
  return counts
}
