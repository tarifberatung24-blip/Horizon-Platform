/**
 * Free daily AI allowance: every user gets a fixed number of whole AI tasks per day
 * (default 1: one letter understood, one letter written). Going over is not a punishment
 * and never turns an account into a paid one by itself: the user is told the allowance is
 * used and when it renews, and a paid plan lifts it (not sold yet). Re-opening something
 * already explained is free because it costs no AI money.
 *
 * The counter is the durable rate limiter (no new table). The owner and other admins are exempt.
 */
import { adminEmailsFromEnv } from "@/lib/admin/admin-emails"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"

const DAY_MS = 24 * 60 * 60_000

/** `HORIZON_FREE_AI_TASKS_PER_DAY`: integer >= 1; anything else keeps the default of 1. */
export function freeDailyAiLimit(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.HORIZON_FREE_AI_TASKS_PER_DAY)
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 1
}

export type FreeAiDecision = { allowed: true } | { allowed: false; retryAfter: number; limit: number }

export async function consumeFreeDailyAiTask(user: { id: string; email?: string | null }): Promise<FreeAiDecision> {
  const email = user.email?.trim().toLowerCase()
  if (email && adminEmailsFromEnv().includes(email)) return { allowed: true }
  const limit = freeDailyAiLimit()
  const rate = await checkRateLimitDurable(`ai-task:day:user:${user.id}`, { limit, windowMs: DAY_MS })
  return rate.allowed ? { allowed: true } : { allowed: false, retryAfter: rate.retryAfter, limit }
}

export const DAILY_LIMIT_CODE = "DAILY_AI_LIMIT"
