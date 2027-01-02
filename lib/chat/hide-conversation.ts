"use server"

import { createCaseEngine } from "@/lib/horizon/case"
import { UUID_PATTERN } from "@/lib/letters/explanation"

/** Removes a conversation from the caller's own list; it stays stored. */
export async function hideConversation(caseId: string): Promise<boolean> {
  if (!UUID_PATTERN.test(caseId)) return false
  const { repository } = await createCaseEngine()
  if (!repository) return false
  return !(await repository.hideConversation(caseId)).error
}
