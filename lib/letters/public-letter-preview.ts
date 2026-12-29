import type { SenderType } from "@/lib/letters/explanation"

/** The answer of `POST /api/public/letter`: nothing of the explanation or the reply is in it. */
export type PublicLetterPreview = {
  senderType: SenderType
  senderName: string
  /** `YYYY-MM-DD` or null. */
  deadline: string | null
  deadlineUnclear: boolean
  /** Pages (1-based) that could not be read; the deadline may be on them. */
  unreadPages: number[]
  confidence: number
}
