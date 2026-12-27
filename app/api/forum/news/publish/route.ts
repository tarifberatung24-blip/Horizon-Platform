import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { z } from "zod"

import { readBearerToken, tokenMatches } from "@/lib/admin/status-report"
import { createJourneyDb } from "@/lib/journey/db"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" }
const HOURLY_LIMIT = 60

/**
 * Second step of the news intake: releases ONE draft that was created through
 * `POST /api/forum/news`, with the same `FORUM_NEWS_TOKEN`. The owner tells the editor to
 * publish an item only after approving that item.
 *
 * The token reaches nothing else: the update only matches an official `news` post that is
 * still a draft and has no author (the marker of API intake; posts written in the admin
 * page carry the admin's id). It cannot edit, hide or delete anything, and cannot touch
 * member posts or users. The owner takes an item down with "Hide" in the forum administration.
 */
export async function POST(request: Request) {
  const expected = (process.env.FORUM_NEWS_TOKEN ?? "").trim()
  if (!expected) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404, headers: NO_STORE })
  if (!tokenMatches(readBearerToken(request.headers.get("authorization")), expected)) {
    return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401, headers: NO_STORE })
  }

  const tokenId = createHash("sha256").update(expected).digest("hex").slice(0, 16)
  const limit = await checkRateLimitDurable(`forum-news-publish:${tokenId}`, { limit: HOURLY_LIMIT, windowMs: 60 * 60_000 })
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
  const parsed = z.object({ id: z.string().uuid() }).safeParse(json)
  if (!parsed.success) return NextResponse.json({ code: "INVALID_BODY" }, { status: 400, headers: NO_STORE })

  const db = createJourneyDb()
  if (!db) return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE })

  const { data, error } = await db
    .from("forum_posts")
    .update({ status: "published", created_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("status", "draft")
    .eq("author_type", "official")
    .eq("official_topic", "news")
    .is("author_id", null)
    .select("id")
  if (error) return NextResponse.json({ code: "PUBLISH_FAILED" }, { status: 500, headers: NO_STORE })
  if (!data?.length) return NextResponse.json({ code: "NOT_A_PENDING_NEWS_DRAFT" }, { status: 404, headers: NO_STORE })
  return NextResponse.json({ id: parsed.data.id, status: "published" }, { headers: NO_STORE })
}
