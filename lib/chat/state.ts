/**
 * Chat-first dashboard — the conversation on screen.
 *
 * A plain reducer so the behaviour (a letter moving from uploading to ready, a
 * run changing status) is testable without a browser. It holds only what is
 * already visible: no document text, no tokens, nothing that is not rendered.
 */

import type { LetterCheck } from "@/lib/letters/redhead"
import type { OfficeReply, ReplyReading } from "@/lib/horizon/inbound/message"
import type { StoredLetterExplanation } from "@/lib/letters/explanation"
import type { ContractExtractedData } from "@/lib/onboarding/contract-extraction"
import type { PhoneCard } from "@/components/phone/phone-call-card"
import type { DocumentKind } from "./document-kind"
import type { RoutedDocumentData } from "./document-router"
import type { LetterFailure } from "./letter-turn"
import type { ChatService } from "./service-intent"

export type LetterPhase = "uploading" | "reading" | "ready" | "failed"

export type ChatItem =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string }
  /** A service opened inside the conversation: job search, CV, benefits, Kindergeld, tax, forum… */
  | { id: string; kind: "service"; service: ChatService; search?: { what: string; where: string }; restored?: boolean }
  /** The phone consultant: a task to confirm, a call under way, or its report. */
  | { id: string; kind: "phone"; card: PhoneCard }
  /** An office's e-mail answer, and the offer to ask again when none came. */
  | { id: string; kind: "reply"; caseId: string; messageId: string; reply: OfficeReply; reading: ReplyReading | null; sent?: boolean }
  | { id: string; kind: "followup"; caseId: string; sourceId: string; to: string; sentOn: string }
  | {
      id: string
      kind: "document"
      filename: string
      documentId: string | null
      phase: "uploading" | "reading" | "ready" | "failed"
      documentKind: DocumentKind | null
      result: RoutedDocumentData | null
      failure: string | null
      uploadCode: string | null
      /** The recipient the person typed next to a pasted letter; wins over the address in the letter. */
      recipient?: string | null
      /** The letter was pasted as text and already stands in the person's own bubble. */
      pasted?: boolean
    }
  /** An e-mail the person asked for in the chat: recipient, German text and one send button. */
  | {
      id: string
      kind: "email"
      phase: "writing" | "ready" | "failed"
      to: string | null
      letter: { german: string; bulgarian: string; subject: string; check?: LetterCheck } | null
      /** The stored message with this text. */
      sourceId?: string | null
      sent?: boolean
      /** The route's error code, so the screen can name the problem. */
      failure: string | null
    }
  | {
      id: string
      kind: "letter"
      filename: string
      documentId: string | null
      phase: LetterPhase
      result: StoredLetterExplanation | null
      failure: LetterFailure | "upload" | null
      /** The upload route's error code, so the screen can name the exact problem. */
      uploadCode: string | null
      /** Authority address found in the letter, for the editable reply recipient. */
      suggestedRecipient?: string | null
      /** The reply was sent earlier in this conversation. */
      sent?: boolean
    }
  | { id: string; kind: "run"; runId: string; caseId: string; status: string; busy: boolean }
  /** A question for data the case strictly needs; the answer resends the same turn. */
  | {
      id: string
      kind: "missing"
      caseId: string
      message: string
      clientTurnId: string
      keys: string[]
      busy: boolean
      done: boolean
    }
  /** The first task opened by onboarding, with its upload and extracted data. */
  | {
      id: string
      kind: "task"
      serviceId: string
      initialMessage: string
      neededData: string[]
      uploadKind: "contract" | "document" | "bill" | null
      phase: "prompt" | "uploading" | "reading" | "ready" | "failed"
      filename: string | null
      documentId: string | null
      fields: ContractExtractedData | null
      holderName: string | null
      holderDiffers: boolean
      holderAcknowledged: boolean
      failure: string | null
    }

export type MissingItem = Extract<ChatItem, { kind: "missing" }>
export type TaskItem = Extract<ChatItem, { kind: "task" }>
export type DocumentItem = Extract<ChatItem, { kind: "document" }>
export type EmailItem = Extract<ChatItem, { kind: "email" }>

export type ChatState = { items: ChatItem[] }

export type ChatAction =
  | { type: "add"; item: ChatItem }
  /** Moves an item to the end without losing what the person already typed into it. */
  | { type: "raise"; id: string }
  | { type: "patch_document"; id: string; patch: Partial<Omit<DocumentItem, "id" | "kind">> }
  | { type: "patch_email"; id: string; patch: Partial<Omit<EmailItem, "id" | "kind">> }
  | { type: "patch_letter"; id: string; patch: Partial<Omit<Extract<ChatItem, { kind: "letter" }>, "id" | "kind">> }
  | { type: "patch_missing"; id: string; patch: Partial<Pick<MissingItem, "keys" | "busy" | "done">> }
  | { type: "patch_task"; id: string; patch: Partial<Omit<TaskItem, "id" | "kind">> }
  | { type: "set_run"; runId: string; patch: Partial<Pick<Extract<ChatItem, { kind: "run" }>, "status" | "busy">> }

export const initialChatState: ChatState = { items: [] }

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "add":
      return state.items.some((item) => item.id === action.item.id) ? state : { items: [...state.items, action.item] }
    case "raise": {
      const raised = state.items.find((item) => item.id === action.id)
      return raised ? { items: [...state.items.filter((item) => item !== raised), raised] } : state
    }
    case "patch_document":
      return {
        items: state.items.map((item) => (item.kind === "document" && item.id === action.id ? { ...item, ...action.patch } : item)),
      }
    case "patch_email":
      return {
        items: state.items.map((item) => (item.kind === "email" && item.id === action.id ? { ...item, ...action.patch } : item)),
      }
    case "patch_letter":
      return {
        items: state.items.map((item) => (item.kind === "letter" && item.id === action.id ? { ...item, ...action.patch } : item)),
      }
    case "patch_missing":
      return {
        items: state.items.map((item) => (item.kind === "missing" && item.id === action.id ? { ...item, ...action.patch } : item)),
      }
    case "patch_task":
      return {
        items: state.items.map((item) => (item.kind === "task" && item.id === action.id ? { ...item, ...action.patch } : item)),
      }
    case "set_run":
      return {
        items: state.items.map((item) => (item.kind === "run" && item.runId === action.runId ? { ...item, ...action.patch } : item)),
      }
  }
}

/** Run statuses after which nothing more will happen without the user. */
export const SETTLED_RUN_STATUSES: readonly string[] = ["completed", "cancelled", "failed", "dead_letter"]

/** True while the engine may still change the run on its own (so the screen keeps checking). */
export function isRunActive(status: string): boolean {
  return status === "queued" || status === "running"
}
