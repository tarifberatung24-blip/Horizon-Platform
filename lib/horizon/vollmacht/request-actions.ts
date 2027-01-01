"use server"

import { createCaseEngine } from "@/lib/horizon/case"
import { askVollmacht, listChatVollmachten, vollmachtAskSchema, type ChatVollmacht } from "./request"

export async function loadChatVollmachten(): Promise<ChatVollmacht[]> {
  const { repository } = await createCaseEngine()
  return repository ? (await listChatVollmachten(repository)).slice(0, 3) : []
}

export async function requestChatVollmacht(input: { institution: string; email: string; locale: string }): Promise<ChatVollmacht | null> {
  const parsed = vollmachtAskSchema.safeParse(input)
  if (!parsed.success) return null
  const { repository } = await createCaseEngine()
  return repository ? askVollmacht(repository, parsed.data) : null
}
