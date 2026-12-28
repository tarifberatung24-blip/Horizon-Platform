/**
 * The visitor's own letter file, kept in their browser (IndexedDB) while they register. It never
 * goes to the server again before they are signed in; then it is uploaded like any other letter.
 */
const DB_NAME = "horizon-public-letter"
const STORE = "pending"
const KEY = "letter"

/** A pending letter is used for this long, then dropped. */
export const PENDING_LETTER_TTL_MS = 24 * 60 * 60_000

export type PendingLetter = { savedAt: number; file: File }

export function isPendingLetterFresh(value: unknown, now: number): value is PendingLetter {
  const pending = value as Partial<PendingLetter> | null | undefined
  return pending?.file instanceof File && typeof pending.savedAt === "number" && now - pending.savedAt <= PENDING_LETTER_TTL_MS
}

/** True when a failed upload may work later; a file the server refuses is not tried again. */
export function shouldKeepPendingLetter(status: number): boolean {
  return status === 401 || status === 429 || status >= 500
}

function run<T>(work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open(DB_NAME, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(STORE, "readwrite")
      const request = work(tx.objectStore(STORE))
      tx.oncomplete = () => {
        db.close()
        resolve(request.result)
      }
      tx.onabort = tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

export async function savePendingLetter(letter: PendingLetter): Promise<void> {
  await run((store) => store.put(letter, KEY))
}

export async function clearPendingLetter(): Promise<void> {
  await run((store) => store.delete(KEY))
}

/** Reads and removes the letter in one transaction, so two tabs cannot upload it twice. */
export async function takePendingLetter(now = Date.now()): Promise<PendingLetter | null> {
  const value = await run<unknown>((store) => {
    const request = store.get(KEY)
    request.onsuccess = () => store.delete(KEY)
    return request
  })
  return isPendingLetterFresh(value, now) ? value : null
}
