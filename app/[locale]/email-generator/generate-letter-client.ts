"use client"

import type { LetterCheck } from "@/lib/letters/redhead"

export type Recipient =
  | "Finanzamt"
  | "Jobcenter"
  | "Familienkasse"
  | "Health Insurance"
  | "Other"

export type LetterResult =
  | { error: true; code?: string; message?: string }
  | {
      german: string
      bulgarian: string
      /** Proposed from the letter itself; empty when the model gave none that can be used. */
      subject: string
      /** RedHead's verdict on the dates and amounts of the text. */
      check?: LetterCheck
      caseId?: string
      messageId?: string
    }

export async function requestLetter({
  description,
  recipient,
  locale,
  caseId,
  senderName,
  context,
}: {
  description: string
  recipient: Recipient
  locale: string
  caseId?: string | null
  senderName?: string
  context?: string | null
}): Promise<LetterResult> {
  const response = await fetch("/api/generate-letter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      description,
      recipient,
      userLanguage: locale === "bg" ? "bg" : "de",
      ...(caseId ? { caseId } : {}),
      ...(senderName ? { senderName } : {}),
      ...(context ? { context } : {}),
    }),
  })

  if (!response.ok) {
    let message = "Letter generation failed."
    try {
      const json = (await response.json()) as { code?: string; error?: string }
      if (json.error) message = json.error
      return { error: true, code: json.code, message }
    } catch {
      // ignore
    }
    return { error: true, message }
  }

  const json = (await response.json()) as {
    german?: string
    bulgarian?: string
    subject?: string
    check?: LetterCheck
    caseId?: string
    messageId?: string
  }

  return {
    german: json.german ?? "",
    bulgarian: json.bulgarian ?? "",
    subject: json.subject ?? "",
    ...(json.check ? { check: json.check } : {}),
    ...(typeof json.caseId === "string" && json.caseId ? { caseId: json.caseId } : {}),
    ...(typeof json.messageId === "string" && json.messageId ? { messageId: json.messageId } : {}),
  }
}
