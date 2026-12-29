import type { SupabaseClient } from "@supabase/supabase-js"
import { forgetPhoneSound, PHONE_SOUNDS, readPhoneSound, type PhoneSound } from "./agent-client"

/**
 * Recordings live in the person's own account: the private bucket `call-recordings`,
 * under `<user id>/<call id>/`. Everything here runs with the person's session, so the
 * bucket's policies decide, not this code.
 */
const BUCKET = "call-recordings"
const pathOf = (userId: string, callId: string, sound: PhoneSound) => `${userId}/${callId}/${sound}.wav`

async function store(supabase: SupabaseClient, userId: string, callId: string, sound: PhoneSound, wav: ArrayBuffer): Promise<boolean> {
  const { error } = await supabase.storage.from(BUCKET).upload(pathOf(userId, callId, sound), wav, { contentType: "audio/wav", upsert: false })
  return !error || /exists/i.test(error.message)
}

/** Moves a finished call's sound from the agent into the account. The agent forgets it only when all of it arrived. */
export async function keepRecordings(supabase: SupabaseClient, userId: string, callId: string): Promise<boolean> {
  const kept = await Promise.all(
    PHONE_SOUNDS.map(async (sound) => {
      const wav = await readPhoneSound(callId, sound)
      return wav === "missing" || (wav !== "unreachable" && (await store(supabase, userId, callId, sound, wav)))
    }),
  )
  const all = kept.every(Boolean)
  if (all) await forgetPhoneSound(callId)
  return all
}

/** The sound as an answer a player can seek in; Safari on the iPhone plays nothing without ranges. */
export async function playRecording(supabase: SupabaseClient, userId: string, callId: string, sound: PhoneSound, range: string | null): Promise<Response | "missing" | "unreachable"> {
  const signed = await supabase.storage.from(BUCKET).createSignedUrl(pathOf(userId, callId, sound), 60)
  if (signed.data?.signedUrl) {
    const stored = await fetch(signed.data.signedUrl, { headers: range ? { Range: range } : {}, cache: "no-store" }).catch(() => null)
    if (stored?.ok) {
      const headers = playerHeaders()
      for (const name of ["Content-Length", "Content-Range"]) {
        const value = stored.headers.get(name)
        if (value) headers.set(name, value)
      }
      return new Response(stored.body, { status: stored.status, headers })
    }
  }
  // Not in the account (yet): straight from the agent.
  const wav = await readPhoneSound(callId, sound)
  return typeof wav === "string" ? wav : partOf(wav, range)
}

const playerHeaders = () => new Headers({ "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" })

/** One byte range of the file, or all of it. */
export function partOf(wav: ArrayBuffer, range: string | null): Response {
  const headers = playerHeaders()
  const size = wav.byteLength
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? "")
  if (!asked || (!asked[1] && !asked[2])) {
    headers.set("Content-Length", String(size))
    return new Response(wav, { headers })
  }
  const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]))
  const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1
  if (start > end) {
    headers.set("Content-Range", `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`)
  headers.set("Content-Length", String(end - start + 1))
  return new Response(wav.slice(start, end + 1), { status: 206, headers })
}
