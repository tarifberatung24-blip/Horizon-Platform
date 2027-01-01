/**
 * What RedHead caught stays with the person: the next answer or letter for them is written with
 * that mistake named in its instructions. Only the kind is kept (a date, an amount), never the
 * value or any text. Stored as case audit events, so it needs no table of its own.
 */
import type { CaseEngineRepository } from "@/lib/horizon/case"
import type { LetterCheck } from "./redhead"

export const REDHEAD_CAUGHT = "redhead_caught"

const RULES = {
  date: "An earlier answer to this person named a date that was in none of their documents or words. Write a date only if it is given there, exactly as given.",
  amount: "An earlier answer to this person named an amount that was in none of their documents or words. Write an amount only if it is given there, exactly as given.",
}
type Kind = keyof typeof RULES

/** A catch that cannot be stored never breaks the answer it belongs to. */
export async function rememberCatch(
  repository: Pick<CaseEngineRepository, "appendAudit"> | null | undefined,
  caseId: string | null,
  source: "mail" | "chat" | "letter",
  check: LetterCheck | undefined,
): Promise<void> {
  if (!repository || check?.status !== "returned") return
  const kinds = [...new Set(check.notes.map((note) => note.kind))]
  // Called inside then(), so a repository that throws at once is caught like one that rejects.
  await Promise.resolve().then(() => repository.appendAudit(caseId, REDHEAD_CAUGHT, { source, kinds })).catch(() => null)
}

/** The rules learned from this person's earlier catches; empty when there are none. */
export async function lessons(repository: Pick<CaseEngineRepository, "listMyAudit"> | null | undefined): Promise<string> {
  const events = (await Promise.resolve().then(() => repository?.listMyAudit([REDHEAD_CAUGHT], 20)).catch(() => null))?.data ?? []
  const caught = new Set(events.flatMap((event) => (Array.isArray(event.metadata.kinds) ? event.metadata.kinds : [])))
  return (Object.keys(RULES) as Kind[]).filter((kind) => caught.has(kind)).map((kind) => RULES[kind]).join("\n")
}
