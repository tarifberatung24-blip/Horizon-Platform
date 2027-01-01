const CACHE_NAME = "horizon-shell-v2"
const SHELL_ASSETS = ["/icon.svg", "/icons/horizon-512.png", "/manifest.json"]
// What another app shared to HORIZON waits here, on the device only, until the chat takes it.
// The names and the entry format are shared with lib/chat/shared-intake.ts.
const SHARE_CACHE = "horizon-share"
const SHARE_PATH = "/api/share-target"
const SHARE_META = "/__shared/meta"
const SHARE_FILE = "/__shared/file/"
const MAX_SHARED_FILES = 5

async function storeShare(request) {
  const form = await request.formData()
  const parts = [...new Set(["title", "text", "url"].map((key) => form.get(key)).filter((value) => typeof value === "string").map((value) => value.trim()).filter(Boolean))]
  // A title or link that the text already holds is not written twice.
  const text = parts.filter((part) => !parts.some((other) => other !== part && other.includes(part)))
  const files = form.getAll("file").filter((file) => typeof file !== "string" && file.size > 0).slice(0, MAX_SHARED_FILES)
  await caches.delete(SHARE_CACHE)
  const cache = await caches.open(SHARE_CACHE)
  await Promise.all(files.map((file, index) => cache.put(SHARE_FILE + index, new Response(file, { headers: { "Content-Type": file.type } }))))
  await cache.put(SHARE_META, new Response(JSON.stringify({ at: Date.now(), text: text.join("\n"), files: files.map((file) => ({ name: file.name, type: file.type })) })))
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)))
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME && key !== SHARE_CACHE).map((key) => caches.delete(key)))))
  self.clients.claim()
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  // "Share" → HORIZON: nothing goes to the server here; the chat picks it up.
  if (request.method === "POST" && url.origin === self.location.origin && url.pathname === SHARE_PATH) {
    event.respondWith(storeShare(request)
      .then(() => Response.redirect("/dashboard", 303))
      .catch(() => Response.redirect("/dashboard?share=failed", 303)))
    return
  }
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname.includes("supabase")) return
  if (request.destination !== "style" && request.destination !== "script" && request.destination !== "image" && request.destination !== "font") return
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone()
      void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
    }
    return response
  })))
})
