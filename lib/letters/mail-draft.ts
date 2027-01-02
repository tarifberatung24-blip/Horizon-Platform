/**
 * What the person typed into a prepared e-mail, kept in this browser until it is sent.
 *
 * The prepared text itself is a case message, but the recipient, the corrections and the
 * filled-in gaps live only on screen: leaving the page (to connect Gmail) lost them.
 * Client-side only, keyed by the stored message or document the e-mail belongs to.
 */
import type { LetterCheck } from "./redhead"

export type MailDraft = { to: string; subject: string; body: string; values: Record<string, string>; check?: LetterCheck }

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

const KEY = "horizon-mail-draft:"
const MAX_AGE_MS = 7 * 24 * 60 * 60_000

/** `localStorage` can be missing or refuse access (private mode): then nothing is kept. */
function browserStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function saveMailDraft(id: string, draft: MailDraft, storage = browserStorage(), now = Date.now()) {
  try {
    storage?.setItem(KEY + id, JSON.stringify({ ...draft, at: now }))
  } catch {
    // Full or blocked storage: the form still works, it only forgets on leaving.
  }
}

export function readMailDraft(id: string, storage = browserStorage(), now = Date.now()): MailDraft | null {
  try {
    const raw = storage?.getItem(KEY + id)
    if (!raw) return null
    const { to, subject, body, values, check, at } = JSON.parse(raw) as MailDraft & { at: number }
    const usable = typeof to === "string" && typeof subject === "string" && typeof body === "string" && values && now - at < MAX_AGE_MS
    if (!usable) storage?.removeItem(KEY + id)
    return usable ? { to, subject, body, values, ...(Array.isArray(check?.notes) ? { check } : {}) } : null
  } catch {
    return null
  }
}

export function clearMailDraft(id: string, storage = browserStorage()) {
  try {
    storage?.removeItem(KEY + id)
  } catch {
    // Nothing to clear.
  }
}

/** Where Google brings the person back: the conversation the e-mail was written in. */
export function gmailConnectHref(locale: string, caseId: string): string {
  return `/api/integrations/google/connect?returnTo=${encodeURIComponent(`/${locale}/dashboard?case=${caseId}`)}`
}
