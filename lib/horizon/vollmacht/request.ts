/**
 * A Vollmacht asked for in the chat, without any call: the office the person names is filed in a
 * case as `vollmacht_requested`, and the case card prepares the document from that. Asking again
 * for the same office stays in the same case. Nothing is sent.
 */
import { z } from "zod"
import type { CaseEngineRepository } from "@/lib/horizon/case"

export const CHAT_VOLLMACHT = "vollmacht_requested"

export const vollmachtAskSchema = z.object({
  institution: z.string().trim().min(2).max(120),
  email: z.union([z.literal(""), z.string().trim().email().max(254)]),
  locale: z.enum(["bg", "de"]),
})

export type ChatVollmacht = { caseId: string; requestId: string; institution: string }

type Repository = Pick<CaseEngineRepository, "createCase" | "appendAudit" | "listMyAudit">

/** The offices already asked for, newest first, one per case. */
export async function listChatVollmachten(repository: Pick<CaseEngineRepository, "listMyAudit">): Promise<ChatVollmacht[]> {
  const events = (await repository.listMyAudit([CHAT_VOLLMACHT], 50)).data ?? []
  const byCase = new Map<string, ChatVollmacht>()
  for (const { caseId, metadata } of events) {
    const { requestId, institution } = metadata as { requestId?: unknown; institution?: unknown }
    if (caseId && typeof requestId === "string" && typeof institution === "string" && !byCase.has(caseId)) byCase.set(caseId, { caseId, requestId, institution })
  }
  return [...byCase.values()]
}

export async function askVollmacht(repository: Repository, { institution, email, locale }: z.output<typeof vollmachtAskSchema>, newId = () => crypto.randomUUID()): Promise<ChatVollmacht | null> {
  const name = institution.toLocaleLowerCase("de")
  let caseId = (await listChatVollmachten(repository)).find((asked) => asked.institution.toLocaleLowerCase("de") === name)?.caseId
  if (!caseId) {
    const created = await repository.createCase({ title: `Vollmacht – ${institution}`, module: "general", intent: "explanation", uiLocale: locale, conversationLocale: locale, institution })
    if (created.error || !created.data) return null
    caseId = created.data.id
  }
  const requestId = newId()
  const saved = await repository.appendAudit(caseId, CHAT_VOLLMACHT, { requestId, institution, email, reason: "" })
  return saved.error ? null : { caseId, requestId, institution }
}
