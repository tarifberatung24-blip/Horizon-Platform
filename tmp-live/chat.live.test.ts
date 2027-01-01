// Temporary: one real-model run of "the chat asks for the missing details", invented data only.
import { it, vi } from "vitest"
vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" + Math.random() } } }) }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { first_name: "Иван", last_name: "Тестов" } }) }) }) }) }) }))
vi.mock("@/lib/horizon/case", () => ({ createCaseEngine: async () => null }))
vi.mock("@/lib/horizon/agent-runs/chat-model", async () => {
  const { ovh } = await import("./model")
  class ChatModelError extends Error {}
  return { ChatModelError, resolveChatProviders: () => [{}], chatCompletionChain: async (_: unknown, i: any) => ({ text: await ovh(i) }) }
})
import { POST } from "@/app/api/generate-letter/route"
import { createAssistantStepRunner } from "@/lib/horizon/agent-runs/assistant"
import { buildCaseContext } from "@/lib/horizon/ai/context"
import { conversationContext, detectLetterTurn } from "@/lib/chat/email-intent"
import type { ChatItem } from "@/lib/chat/state"
import { ovh } from "./model"

const talks = [
  ["Искам да прекратя договора си с Vodafone", "Клиентският номер е TEST-448812, искам от 1 март 2027", "Напиши имейла"],
  ["Трябва ми час в Jobcenter", "За документите за Bürgergeld, вторник или четвъртък сутрин, BG номер TEST0001234", "Напиши имейла"],
  ["Искам да плащам на вноски един дълг към инкасо", "Musterinkasso GmbH, номер на преписката MI-2026-77, дългът е 360 евро, мога по 30 евро на месец", "Напиши имейла"],
  ["Напиши имейл до Vodafone, че искам да прекратя договора си"],
  ["Напиши имейл до хазяина, че парното не работи от три дни"],
  ["Какво е Kindergeld и как се кандидатства?"],
  ["Получих писмо от инкасо, какво значи и какво искат от мен?"],
  ["Искам да плащам на вноски към инкасото, как да стане?"],
  ["Искам да обжалвам решение на Jobcenter"],
]

async function email(description: string, context: string | null) {
  const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ description, recipient: "Other", userLanguage: "bg", ...(context ? { context } : {}) }) }))
  const body = await res.json()
  return `EMAIL ${res.status} ${body.subject ?? ""}\n${body.german ?? JSON.stringify(body)}`
}

it("talks", async () => {
  for (const talk of talks) {
    process.stdout.write("\n==========\n")
    const messages: any[] = []
    const items: ChatItem[] = []
    const ctx = buildCaseContext({ case: { id: "c", module: "general", status: "collecting_data", title: talk[0].slice(0, 60), intent: "explanation", institution: null, deadline: null, conversationLocale: "bg" } as any, facts: [], missing: null, drafts: [], approvedDraftIds: [], documentCount: 0 })
    const repository: any = { loadCaseContext: async () => ({ data: ctx, error: null }), listMessages: async () => ({ data: messages, error: null }), loadLetterMaterial: async () => ({ data: [], error: null }), addMessage: async (_: string, m: any) => { messages.push(m); return { data: { id: "m" }, error: null } } }
    const run = createAssistantStepRunner({ repository, apiKeyPresent: () => true, generate: async ({ system, prompt, history }) => ovh({ system, messages: [...(history ?? []), { role: "user", content: prompt }] }) })
    for (const turn of talk) {
      const context = conversationContext(items)
      const routed = detectLetterTurn(turn, { hasContext: Boolean(context) })
      items.push({ id: String(items.length), kind: "user", text: turn })
      if (routed?.kind === "email") {
        process.stdout.write(`\n>> ${turn}\n<< ${routed.complete ? await email(turn, context) : "ASKS: what should the e-mail say?"}\n`)
        continue
      }
      messages.push({ role: "user", content: turn })
      const result = await run({ plan: { objective: turn, caseId: "c" }, step: { stepKey: "x:draft_content", agentId: "x", operation: "draft_content" }, signal: new AbortController().signal } as any)
      const answer = result.status === "completed" ? messages.at(-1).content : `FAILED ${result.status}`
      items.push({ id: String(items.length), kind: "assistant", text: answer })
      process.stdout.write(`\n>> ${turn}\n<< ${answer}\n`)
    }
  }
}, 900_000)
