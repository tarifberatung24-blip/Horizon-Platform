import { it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { appendFileSync } from "node:fs"
vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: randomUUID() } } }) }, from: () => { const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { first_name: "Test", last_name: "Person" } }) }; return q } }) }))
vi.mock("@/lib/horizon/case", () => ({ createCaseEngine: async () => null }))
const real = globalThis.fetch
const log = (x: unknown) => appendFileSync(process.env.OVH_OUT!, JSON.stringify(x) + "\n")
vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
  const t = Date.now(); const res = await real(url, init); const body = await res.text()
  let u: any = {}; try { const j = JSON.parse(body); u = { in: j.usage?.prompt_tokens, out: j.usage?.completion_tokens, finish: j.choices?.[0]?.finish_reason, raw: String(j.choices?.[0]?.message?.content).slice(0, 300) } } catch {}
  log({ http: res.status, host: new URL(url).host, sec: (Date.now() - t) / 1000, u })
  return new Response(body, { status: res.status })
})
process.env.HORIZON_BUILD_MODE = "on"
it("letters", async () => {
  const { POST } = await import("@/app/api/generate-letter/route")
  for (const [recipient, description] of [
    ["Other", "Уважаеми господин хазяин, парното в хола не работи от три дни и е много студено. Моля да изпратите техник тази седмица."],
    ["Jobcenter", "Моля за удължаване на срока за подаване на документите с две седмици, защото работодателят още не ми е дал фишовете."],
    ["Other", "Привет Петер, това е тестов имейл. Искам да проверя дали стига до теб. Пиши ми, като го получиш."],
  ]) {
    const r = await POST(new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ description, recipient, userLanguage: "bg" }) }))
    log({ letter: r.status, body: await r.json() })
  }
}, 600_000)
it("chat", async () => {
  const { createAssistantStepRunner } = await import("@/lib/horizon/agent-runs/assistant")
  for (const [objective, history] of [
    ["Какво е Kindergeld и как да го поискам?", []],
    ["Получих Mahnung за 45 евро, но вече платих. Какво да направя?", []],
    ["А какъв е срокът?", [{ role: "user", content: "Искам да възразя срещу решение на Jobcenter." }, { role: "assistant", content: "Можете да подадете Widerspruch срещу решението." }]],
  ] as any) {
    let answer = ""
    const repository: any = { loadCaseContext: async () => ({ data: { caseId: "c", documentIds: [], conversationLocale: "bg" }, error: null }), loadLetterMaterial: async () => ({ data: [], error: null }), listMessages: async () => ({ data: history, error: null }), addMessage: async (_: string, m: any) => { answer = m.content; return { data: { id: "m" }, error: null } } }
    const out = await createAssistantStepRunner({ repository })({ plan: { runId: "r", ownerId: "o", traceId: "t", caseId: "c", objective, leadAgent: "finance-tax", steps: [] }, step: { stepKey: "s", agentId: "finance-tax", operation: "draft_content" }, attempt: 1, signal: new AbortController().signal } as any)
    log({ chat: objective, out, answer })
  }
}, 600_000)
it("translations", async () => {
  const { translateSiteMessageDetailed } = await import("@/lib/welcome-desk/translation")
  for (const [t, s, g] of [["Утре идвам в 7:30 на обекта, но ми трябват работни обувки номер 43.", "bg", "de"], ["Bitte bringen Sie am Montag Ihren Ausweis und die Steuer-ID mit.", "de", "bg"], ["Bună ziua, când primesc contractul de muncă semnat?", "ro", "de"]] as any)
    log({ translation: t, result: await translateSiteMessageDetailed(t, s, g) })
}, 600_000)
