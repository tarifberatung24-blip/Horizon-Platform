/**
 * Hands the values read from a document in the chat over to the wizard page.
 * They stay in this browser tab (sessionStorage), are removed when the wizard
 * takes them, and never travel in the address.
 */
import type { FormFields, FormKind } from "./form-fields"

const key = (kind: FormKind) => `horizon-wizard-prefill-${kind}`

export function storePrefill(kind: FormKind, fields: FormFields): void {
  try {
    sessionStorage.setItem(key(kind), JSON.stringify(fields))
  } catch {
    // Without storage the wizard simply opens empty.
  }
}

export function takePrefill(kind: FormKind): FormFields | null {
  try {
    const raw = sessionStorage.getItem(key(kind))
    if (!raw) return null
    sessionStorage.removeItem(key(kind))
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    const out: FormFields = {}
    for (const [name, value] of Object.entries(parsed)) if (typeof value === "string") out[name] = value
    return Object.keys(out).length ? out : null
  } catch {
    return null
  }
}
