import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { isMissingTableError, profileToRow, rowToProfile, saveProfileBodySchema } from "@/lib/jobs/profile"

export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" }
const COLUMNS = "occupation, place, languages, licence, contact_email, contact_phone"

/**
 * /api/horizon/jobs/profile — the signed-in person's own job seeker profile.
 * GET reads it, POST saves it (needs `consent: true`), DELETE removes it, which
 * withdraws the consent. Row level security keeps every row to its owner, and no
 * company can read it. If the migration is not applied yet the answer is 503
 * `PROFILE_UNAVAILABLE`, and the CV screen simply hides the option.
 */
async function currentUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return { supabase, user }
}

export async function GET() {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  const { data, error } = await supabase.from("job_seeker_profiles").select(COLUMNS).eq("user_id", user.id).maybeSingle()
  if (isMissingTableError(error ?? undefined)) return NextResponse.json({ code: "PROFILE_UNAVAILABLE" }, { status: 503, headers: NO_STORE })
  if (error) return NextResponse.json({ code: "PROFILE_FAILED" }, { status: 502, headers: NO_STORE })
  return NextResponse.json({ profile: data ? rowToProfile(data) : null }, { headers: NO_STORE })
}

export async function POST(request: Request) {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  const parsed = saveProfileBodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })
  const rate = checkRateLimit(`jobs:profile:${user.id}`, { limit: 20, windowMs: 60 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED", retryAfter: rate.retryAfter }, { status: 429 })

  const { error } = await supabase.from("job_seeker_profiles").upsert(profileToRow(user.id, parsed.data.profile), { onConflict: "user_id" })
  if (isMissingTableError(error ?? undefined)) return NextResponse.json({ code: "PROFILE_UNAVAILABLE" }, { status: 503, headers: NO_STORE })
  if (error) return NextResponse.json({ code: "PROFILE_FAILED" }, { status: 502, headers: NO_STORE })
  return NextResponse.json({ saved: true }, { headers: NO_STORE })
}

export async function DELETE() {
  const { supabase, user } = await currentUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  const { error } = await supabase.from("job_seeker_profiles").delete().eq("user_id", user.id)
  if (isMissingTableError(error ?? undefined)) return NextResponse.json({ code: "PROFILE_UNAVAILABLE" }, { status: 503, headers: NO_STORE })
  if (error) return NextResponse.json({ code: "PROFILE_FAILED" }, { status: 502, headers: NO_STORE })
  return NextResponse.json({ deleted: true }, { headers: NO_STORE })
}
