"use server"

import { after } from "next/server"
import { z } from "zod"
import { createCaseEngine } from "@/lib/horizon/case"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"
import { sentMandate } from "@/lib/horizon/vollmacht/mandate"
import { createClient } from "@/lib/supabase/server"
import { cancelPhoneJob, isPhoneAvailable, readPhoneCall, sendPhoneJob } from "./agent-client"
import { CALL_LANGUAGES } from "./job"
import { keepRecordings } from "./recordings"
import { checkCall, chooseTime, isOpenCall, previewCall, startCall, type CallProgress, type ChooseTimeResult, type MandateLookup, type PhonePreview, type StartCallResult } from "./service"

const DAY = 24 * 60 * 60_000
const agent = { send: sendPhoneJob, read: readPhoneCall }

async function open() {
  if (!isPhoneAvailable()) return null
  const engine = await createCaseEngine()
  return engine.repository && engine.userId ? { repository: engine.repository, userId: engine.userId } : null
}

const previewInput = z.object({ task: z.string().max(600), caseId: z.string().uuid().nullable() })

/** Null when the phone consultant is not running here, or nobody is signed in. */
export async function preparePhoneCall(input: z.input<typeof previewInput>): Promise<PhonePreview | null> {
  const parsed = previewInput.safeParse(input)
  const engine = parsed.success ? await open() : null
  return engine && parsed.success ? previewCall(engine.repository, parsed.data) : null
}

const startInput = z.object({
  callId: z.string().uuid(),
  caseId: z.string().uuid().nullable(),
  number: z.string().trim().min(3).max(40),
  callee: z.string().trim().min(2).max(120),
  task: z.string().trim().min(5).max(600),
  callLanguage: z.enum(CALL_LANGUAGES),
  locale: z.enum(["bg", "de"]),
})

/** The person's one "yes". From here the consultant works on its own. */
export async function startPhoneCall(input: z.input<typeof startInput>): Promise<StartCallResult | { status: "invalid" | "unavailable" | "name_missing" | "rate_limited" }> {
  const parsed = startInput.safeParse(input)
  if (!parsed.success) return { status: "invalid" }
  const engine = await open()
  if (!engine) return { status: "unavailable" }
  const caller = await callerOf(engine.userId)
  if (typeof caller === "string") return { status: caller }
  return startCall(engine.repository, agent, { ...parsed.data, ...caller }, await mandateOf(engine.userId))
}

async function mandateOf(userId: string): Promise<MandateLookup> {
  const supabase = await createClient()
  return (caseId) => sentMandate(supabase, userId, caseId)
}

/** Name and daily limit, the same for a first and for a second call. */
async function callerOf(userId: string): Promise<{ client: string } | "name_missing" | "rate_limited"> {
  // The office is told for whom the call is; a call without a name would be refused anyway.
  const supabase = await createClient()
  const profile = await supabase.from("profiles").select("first_name,last_name").eq("id", userId).maybeSingle()
  const client = [profile.data?.first_name, profile.data?.last_name].filter(Boolean).join(" ").trim()
  if (!client) return "name_missing"
  const rate = await checkRateLimitDurable(`phone:start:user:${userId}`, { limit: 5, windowMs: DAY })
  return rate.allowed ? { client } : "rate_limited"
}

const chooseInput = z.object({
  caseId: z.string().uuid(),
  callId: z.string().uuid(),
  choice: z.union([z.object({ date: z.string().max(10), time: z.string().max(5) }), z.object({ wish: z.string().trim().min(2).max(300) })]),
  locale: z.enum(["bg", "de"]),
})

/** The person picked one of the times the office offered: this is the yes for the one call that confirms it. */
export async function chooseOfferedTime(input: z.input<typeof chooseInput>): Promise<ChooseTimeResult | { status: "invalid" | "unavailable" | "name_missing" | "rate_limited" }> {
  const parsed = chooseInput.safeParse(input)
  if (!parsed.success) return { status: "invalid" }
  const engine = await open()
  if (!engine) return { status: "unavailable" }
  const caller = await callerOf(engine.userId)
  if (typeof caller === "string") return { status: caller }
  return chooseTime(engine.repository, agent, { ...parsed.data, ...caller }, await mandateOf(engine.userId))
}

export async function checkPhoneCall(caseId: string, callId: string): Promise<CallProgress | null> {
  if (!z.string().uuid().safeParse(caseId).success || !z.string().uuid().safeParse(callId).success) return null
  const engine = await open()
  if (!engine) return null
  const progress = await checkCall(engine.repository, agent, caseId, callId)
  if (progress.state === "done" && progress.filedNow && progress.recording) {
    // The report is shown at once; the sound moves into the account behind it.
    const supabase = await createClient()
    after(() => keepRecordings(supabase, engine.userId, callId))
  }
  return progress
}

/** "Stop": the consultant says goodbye and hangs up. The result arrives like any other. */
export async function stopPhoneCall(caseId: string, callId: string): Promise<boolean> {
  if (!z.string().uuid().safeParse(caseId).success || !z.string().uuid().safeParse(callId).success) return false
  const engine = await open()
  return Boolean(engine && (await isOpenCall(engine.repository, caseId, callId)) && (await cancelPhoneJob(callId)))
}
