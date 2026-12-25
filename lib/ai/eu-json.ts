import type { z } from "zod"
import { chatCompletionChain, resolveEuProviders } from "@/lib/horizon/agent-runs/chat-model"

/** Thinking plus a whole document as JSON: a five-line letter alone took 28 s and 5,900 tokens. Same wait as the letter explainer. */
const OVH_JSON_TIMEOUT_MS = 120_000
const OVH_JSON_MAX_TOKENS = 16_000
const EU_JSON_BUDGET_MS = 150_000

/**
 * One JSON answer from the EU providers (OVH, then Mistral), checked against the
 * caller's schema. `null` means OVH is not configured or not allowed on this host,
 * so the caller may use its older provider. A failed call or an unreadable answer
 * throws and is never retried with another provider group.
 */
export async function generateEuJson<T extends z.ZodTypeAny>(input: { schema: T; system: string; text: string }): Promise<z.infer<T> | null> {
  const providers = resolveEuProviders().map((provider) => provider.id === "ovh"
    ? { ...provider, maxTokens: OVH_JSON_MAX_TOKENS, timeoutMs: OVH_JSON_TIMEOUT_MS }
    : { ...provider, maxTokens: 3000 })
  if (providers.length === 0) return null
  const answer = await chatCompletionChain(providers, {
    system: input.system,
    messages: [{ role: "user", content: input.text }],
    json: true,
    budgetMs: EU_JSON_BUDGET_MS,
  })
  let parsed: unknown
  try {
    parsed = JSON.parse(answer.text)
  } catch {
    throw new Error("AI_INVALID_ANSWER")
  }
  const result = input.schema.safeParse(parsed)
  // The zod message can quote document text, so only a code leaves this function.
  if (!result.success) throw new Error("AI_INVALID_ANSWER")
  return result.data
}
