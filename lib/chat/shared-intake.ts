/**
 * What another app (WhatsApp, the gallery) shared to the installed HORIZON app.
 * `public/sw.js` keeps it in the browser's cache on the device; the chat takes it
 * from there once. Signing in may come in between, so it waits for a while.
 */
const SHARE_CACHE = "horizon-share"
const SHARE_META = "/__shared/meta"
const SHARE_FILE = "/__shared/file/"
/** Older than this is dropped unread: a later user of the same phone must not get it. */
export const SHARE_TTL_MS = 15 * 60 * 1000

export type SharedContent = { text: string; files: File[] }

export async function takeSharedContent(now = Date.now()): Promise<SharedContent | null> {
  if (typeof caches === "undefined") return null
  try {
    const cache = await caches.open(SHARE_CACHE)
    const stored = await cache.match(SHARE_META)
    if (!stored) return null
    // Whoever removes the entry owns it, so two open screens never send it twice.
    if (!(await cache.delete(SHARE_META))) return null
    const meta = (await stored.json()) as { at?: number; text?: string; files?: Array<{ name?: string; type?: string }> }
    const fresh = typeof meta.at === "number" && now - meta.at <= SHARE_TTL_MS
    const files: File[] = []
    for (const [index, info] of (fresh ? (meta.files ?? []) : []).entries()) {
      const entry = await cache.match(`${SHARE_FILE}${index}`)
      if (entry) files.push(new File([await entry.blob()], info.name || `shared-${index + 1}`, { type: info.type ?? "" }))
    }
    await caches.delete(SHARE_CACHE)
    const text = fresh ? (meta.text ?? "").trim() : ""
    return text || files.length ? { text, files } : null
  } catch {
    return null
  }
}
