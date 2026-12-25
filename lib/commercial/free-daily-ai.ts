/**
 * Free daily AI allowance: every user gets a fixed number of whole AI tasks per day
 * (default 1 per kind). One whole letter flow is "understand" + "write the reply", so each
 * kind has its own allowance and a letter can be finished on the same day. Going over is not
 * a punishment and never turns an account into a paid one by itself: the user is told the
 * allowance is used and when it renews; a paid plan would lift it (not sold yet).
 *
 * Writing a letter counts when it is SENT (`letter-send`), as the owner defined it, so a poor
 * draft or a second try at the wording does not end the day. `letter-write` counts the drafts
 * and only caps the model calls (`LETTER_DRAFTS_PER_TASK` per allowed letter).
 *
 * Two steps so a failed AI call costs nothing: `peek` before the model call (read only),
 * `commit` after a successful result. Counter = the durable rate limiter table, no new table.
 * Admins are exempt. If the table cannot be read, the check is open (the burst limits remain).
 */
import { adminEmailsFromEnv } from "@/lib/admin/admin-emails"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"

const DAY_MS = 24 * 60 * 60_000

export type FreeAiKind = "letter-explain" | "letter-write" | "letter-send" | "cv"
export const DAILY_LIMIT_CODE = "DAILY_AI_LIMIT"

/** `HORIZON_FREE_AI_TASKS_PER_DAY`: integer 1..100; anything else keeps the default of 1. */
export function freeDailyAiLimit(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.HORIZON_FREE_AI_TASKS_PER_DAY)
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 1
}

/** Model calls allowed for one free letter: the first draft plus corrections. */
export const LETTER_DRAFTS_PER_TASK = 5

const limitFor = (kind: FreeAiKind) => freeDailyAiLimit() * (kind === "letter-write" ? LETTER_DRAFTS_PER_TASK : 1)

export type FreeAiDecision = { allowed: true } | { allowed: false; retryAfter: number; limit: number }

const keyFor = (kind: FreeAiKind, userId: string) => `ai-task:${kind}:user:${userId}`

function isExempt(user: { email?: string | null }): boolean {
  const email = user.email?.trim().toLowerCase()
  return Boolean(email && adminEmailsFromEnv().includes(email))
}

type BucketReader = {
  from: (t: string) => { select: (c: string) => { eq: (c: string, v: string) => { maybeSingle: () => PromiseLike<{ data: { hits: number; window_start: string } | null; error: unknown }> } } }
}

/** Read only: has this user used the day's allowance for this kind? */
export async function peekFreeDailyAiTask(user: { id: string; email?: string | null }, kind: FreeAiKind): Promise<FreeAiDecision> {
  if (isExempt(user)) return { allowed: true }
  const limit = limitFor(kind)
  try {
    const { createAdminClient } = await import("@/lib/office/supabase/admin")
    const admin = createAdminClient() as unknown as BucketReader | null
    if (!admin) return { allowed: true }
    const { data, error } = await admin.from("rate_limit_buckets").select("hits,window_start").eq("key", keyFor(kind, user.id)).maybeSingle()
    if (error || !data) return { allowed: true }
    const start = Date.parse(data.window_start)
    const retryAfter = Math.ceil((start + DAY_MS - Date.now()) / 1000)
    if (!Number.isFinite(start) || retryAfter <= 0 || data.hits < limit) return { allowed: true }
    return { allowed: false, retryAfter, limit }
  } catch {
    return { allowed: true }
  }
}

/** Counts one finished task. Call only after the AI answer was good. */
export async function commitFreeDailyAiTask(user: { id: string; email?: string | null }, kind: FreeAiKind): Promise<void> {
  if (isExempt(user)) return
  await checkRateLimitDurable(keyFor(kind, user.id), { limit: limitFor(kind), windowMs: DAY_MS }).catch(() => null)
}
