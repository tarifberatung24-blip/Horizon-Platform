import { createHash } from "node:crypto"
import { NextResponse } from "next/server"

import { readBearerToken, tokenMatches } from "@/lib/admin/status-report"
import { forumNewsApiSchema } from "@/lib/forum/contract"
import { createJourneyDb } from "@/lib/journey/db"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" }
const NEWS_TOKEN_ENV = "FORUM_NEWS_TOKEN"
const HOURLY_LIMIT = 20

/**
 * Intake for an external news editor. Creates an official `news` forum post as a DRAFT only;
 * a person publishes it from the forum administration page, so nothing goes public from here.
 *
 * Disabled (404) until `FORUM_NEWS_TOKEN` is set on the host; then it needs
 * `Authorization: Bearer <token>` (constant-time compare, 401 otherwise). At most 20 requests
 * per hour per token, counted in the database so a restart or a second machine cannot reset it.
 */
export async function POST(request: Request) {
  const expected = (process.env[NEWS_TOKEN_ENV] ?? "").trim()
  if (!expected) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404, headers: NO_STORE })
  if (!tokenMatches(readBearerToken(request.headers.get("authorization")), expected)) {
    return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401, headers: NO_STORE })
  }

  const tokenId = createHash("sha256").update(expected).digest("hex").slice(0, 16)
  const limit = await checkRateLimitDurable(`forum-news:${tokenId}`, { limit: HOURLY_LIMIT, windowMs: 60 * 60_000 })
  if (!limit.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED" },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.max(1, limit.retryAfter)) } },
    )
  }

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ code: "INVALID_JSON" }, { status: 400, headers: NO_STORE })
  }
  const parsed = forumNewsApiSchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      { code: "INVALID_BODY", fields: parsed.error.issues.map((issue) => issue.path.join(".")) },
      { status: 400, headers: NO_STORE },
    )
  }

  const db = createJourneyDb()
  if (!db) return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE })

  const groupId = parsed.data.translation_group_id ?? crypto.randomUUID()
  const { data, error } = await db
    .from("forum_posts")
    .insert({
      author_id: null,
      author_type: "official",
      category: "announcement",
      official_topic: "news",
      language: parsed.data.language,
      translation_group_id: groupId,
      source_name: parsed.data.source_name,
      source_url: parsed.data.source_url,
      title: parsed.data.title,
      body: parsed.data.body,
      status: "draft",
      is_pinned: false,
      is_locked: false,
    })
    .select("id")
    .single()
  if (error || !data) {
    // 23505: this group already has a version in that language.
    const duplicate = (error as { code?: string } | null)?.code === "23505"
    return NextResponse.json({ code: duplicate ? "VERSION_EXISTS" : "INSERT_FAILED" }, { status: duplicate ? 409 : 500, headers: NO_STORE })
  }
  return NextResponse.json({ id: (data as { id: string }).id, translation_group_id: groupId }, { status: 201, headers: NO_STORE })
}
