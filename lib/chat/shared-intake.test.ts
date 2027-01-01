import { readFileSync } from "node:fs"
import vm from "node:vm"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SHARE_TTL_MS, takeSharedContent } from "./shared-intake"

/** The parts of the Cache API that the worker and the chat use. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>()
  return {
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Response>()
      stores.set(name, store)
      return {
        put: async (key: string, value: Response) => void store.set(key, value),
        match: async (key: string) => store.get(key)?.clone(),
        delete: async (key: string) => store.delete(key),
      }
    },
    delete: async (name: string) => stores.delete(name),
  }
}

/** Runs the real `public/sw.js` and hands it one request, as the browser would. */
async function share(form: FormData, caches: ReturnType<typeof fakeCaches>) {
  const listeners: Record<string, (event: unknown) => void> = {}
  const self = { location: { origin: "https://horizon.test" }, addEventListener: (name: string, fn: (event: unknown) => void) => void (listeners[name] = fn) }
  const redirect = (url: string, status: number) => ({ url, status })
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), { self, caches, URL, Response: Object.assign(function (body: BodyInit, init?: ResponseInit) { return new Response(body, init) }, { redirect }), Date, JSON, Promise })
  let answer: Promise<{ url: string; status: number }> | undefined
  listeners.fetch({ request: { method: "POST", url: "https://horizon.test/api/share-target", formData: async () => form }, respondWith: (value: typeof answer) => void (answer = value) })
  return answer
}

describe("share to HORIZON", () => {
  afterEach(() => vi.unstubAllGlobals())

  const setup = () => {
    const caches = fakeCaches()
    vi.stubGlobal("caches", caches)
    return caches
  }

  it("hands a shared message to the chat exactly once", async () => {
    const caches = setup()
    const form = new FormData()
    form.append("text", "Dein Urlaub ist vom 3. bis 7. März genehmigt.")
    expect(await share(form, caches)).toEqual({ url: "/dashboard", status: 303 })
    expect(await takeSharedContent()).toEqual({ text: "Dein Urlaub ist vom 3. bis 7. März genehmigt.", files: [] })
    expect(await takeSharedContent()).toBeNull()
  })

  it("hands over a shared screenshot with its name, type and bytes", async () => {
    const caches = setup()
    const form = new FormData()
    form.append("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "Screenshot.png", { type: "image/png" }))
    await share(form, caches)
    const shared = await takeSharedContent()
    expect(shared?.files.map((file) => [file.name, file.type, file.size])).toEqual([["Screenshot.png", "image/png", 4]])
  })

  it("joins title, text and link without repeating them", async () => {
    const caches = setup()
    const form = new FormData()
    form.append("title", "Plan")
    form.append("text", "Plan: https://example.org/p")
    form.append("url", "https://example.org/p")
    await share(form, caches)
    expect((await takeSharedContent())?.text).toBe("Plan: https://example.org/p")
  })

  it("drops what waited too long", async () => {
    const caches = setup()
    const form = new FormData()
    form.append("text", "alt")
    await share(form, caches)
    expect(await takeSharedContent(Date.now() + SHARE_TTL_MS + 1000)).toBeNull()
    expect(await takeSharedContent()).toBeNull()
  })

  it("is announced in the manifest with the address the worker answers", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"))
    expect(manifest.share_target).toMatchObject({ action: "/api/share-target", method: "POST", enctype: "multipart/form-data" })
    expect(manifest.share_target.params.files[0].name).toBe("file")
  })
})
