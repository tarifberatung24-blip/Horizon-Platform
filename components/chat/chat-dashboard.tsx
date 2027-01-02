"use client"

import { letterStamp } from "@/lib/letters/redhead"
import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, FileText, Paperclip, RefreshCw, ScanLine, Send, SendHorizontal, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n/language-context"
import { useShellHistory } from "@/components/ui/shell-history"
import { hideConversation } from "@/lib/chat/hide-conversation"
import type { ChatCard } from "@/lib/chat/chat-card"
import { localizedPath } from "@/lib/i18n/routing"
import { useRouter } from "next/navigation"
import { Badge, GlassCard, PillButton, glassSurface, pillClassName, type BadgeTone } from "@/components/ui/desk"
import { DocumentScanner } from "@/components/scanner/document-scanner"
import { UploadEntry } from "@/components/upload/upload-entry"
import type { ScanPage } from "@/lib/scanner/session"
import { scannerCopy } from "@/lib/horizon/vollmacht/scanner-copy"
import { scanPagesToPdf } from "@/lib/letters/scan-to-pdf"
import { daysUntil, resolveUrgency, type StoredLetterExplanation, type Urgency } from "@/lib/letters/explanation"
import { chatSteps, mentionsLetter } from "@/lib/chat/letter-turn"
import { DOCUMENT_KINDS, type DocumentKind } from "@/lib/chat/document-kind"
import { FillOfferCard } from "@/components/chat/fill-offer-card"
import { FormOfferCard } from "@/components/chat/form-offer-card"
import { SERVICE_LABELS, ServiceCard, type ChatServiceContext } from "@/components/chat/service-card"
import { renderBold } from "@/lib/chat/render-bold"
import { PhoneCallCard } from "@/components/phone/phone-call-card"
import { chooseOfferedTime, preparePhoneCall } from "@/lib/horizon/phone/actions"
import { detectPhoneTask, matchOffer, type PhoneReportView } from "@/lib/horizon/phone/job"
import { detectServiceIntent, type ChatService, type ServiceIntent } from "@/lib/chat/service-intent"
import { MAX_CHAT_MESSAGE, MAX_PASTED_CHARS, PASTED_LETTER_CHARS } from "@/lib/chat/letter-turn"
import { conversationContext, detectLetterTurn } from "@/lib/chat/email-intent"
import { takeSharedContent } from "@/lib/chat/shared-intake"
import { routeDocument } from "@/lib/chat/document-router"
import { chatReducer, initialChatState, isRunActive, type ChatItem, type DocumentItem, type EmailItem, type MissingItem, type TaskItem } from "@/lib/chat/state"
import { firstTaskUiCopy, getFirstTask } from "@/lib/onboarding/first-task"
import dynamic from "next/dynamic"
import { SCHUFA_CATEGORY_LABEL, type SchufaCategory, type SchufaPlan } from "@/lib/schufa/plan"
import { useClaimRequest } from "@/components/chat/use-claim-request"
import { OwnMailButtons } from "@/components/letters/own-mail-buttons"
import { defaultSubject, remainingPlaceholders } from "@/lib/letters/outgoing-mail"
import { RecipientFinder } from "@/components/letters/recipient-finder"
import { LetterSendForm } from "@/components/letters/letter-send-form"
import { FollowUpCard, OfficeReplyCard } from "@/components/chat/office-reply-card"
import { ReplyDraftSend } from "@/components/letters/reply-draft-send"
import { requestLetter, type LetterResult, type Recipient } from "@/app/[locale]/email-generator/generate-letter-client"
import { mailStamp } from "@/lib/letters/redhead"
import { emailConnectionCopy } from "@/lib/horizon/email/connect-copy"
import type { EditableContractFields } from "@/lib/chat/contract-flow"
import type { CostProfilePrefill } from "@/lib/chat/cost-reduction-flow"

export type ChatEmailConnection = {
  connected: boolean
  email: string | null
  available: boolean
  reconnectRequired: boolean
  unavailableReason: "oauth_not_configured" | "connection_lookup_failed" | null
}

export type ChatEmailCallback = {
  status?: string | null
  error?: string | null
}

export type ChatDashboardProps = {
  firstName?: string | null
  /** First and last name from the profile; signs the e-mails written here. */
  signerName?: string | null
  /** Whether the user's Gmail mailbox is connected (connect link + mailto fallback otherwise). */
  gmailConnected?: boolean
  /** The caller's own mailbox connection state; never contains tokens. */
  emailConnection?: ChatEmailConnection | null
  /** The OAuth callback result carried in the URL when returning to the chat. */
  emailCallback?: ChatEmailCallback | null
  /** A service request to attach to the account after sign-up (`?claim=`). */
  claimRequestId?: string | null
  /** The stored conversation of `initialCase`, so a reload or an opened case shows it. */
  initialItems?: ChatItem[]
  /** A case the user continues here (`?case=<id>`), already checked as theirs on the server. */
  initialCase?: { id: string; title: string } | null
  /** The service chosen first in onboarding (`?start=`), validated by the server. */
  startServiceId?: string | null
  /** Prefills the message box (never sends it); used by deep links such as Control Tower cards. */
  initialDraft?: string | null
  /** Profile values used to prefill chat forms; never tokens. */
  costProfile?: CostProfilePrefill | null
  /** Every conversation that holds something, latest first; shown beside the chat. */
  history?: Array<{ id: string; title: string; at: string }>
  /** What the services opened in the chat need from the server (voice texts, Welcome Desk role). */
  services?: ChatServiceContext
}

const ContractWorkflowCard = dynamic(
  () => import("@/components/chat/contract-workflow-card").then((module) => module.ContractWorkflowCard),
  { ssr: false },
)
const CostReductionCard = dynamic(
  () => import("@/components/chat/cost-reduction-card").then((module) => module.CostReductionCard),
  { ssr: false },
)

const POLL_MS = 6000
/** The services offered as buttons on the empty chat; Welcome Desk opens by typing (or from the menu). */
const CHAT_SERVICE_CHIPS: readonly ChatService[] = ["jobs", "cv", "rights", "kindergeld", "steuer", "forum", "voice"]
const EMAIL_RECIPIENTS: readonly Recipient[] = ["Finanzamt", "Jobcenter", "Familienkasse", "Health Insurance", "Other"]

const urgencyTone: Record<Urgency, BadgeTone> = { high: "negative", medium: "accent", low: "positive" }

type Json = Record<string, unknown>
const asJson = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {})

/**
 * The consumer home: one chat. A photo or file goes in through the composer and
 * comes back as an explanation with the first three steps; a question becomes a
 * run of the Agent Runs Engine that waits for the user's approval before it does
 * anything. Missing information is asked for in the conversation, when it is
 * needed, instead of in a form up front.
 *
 * Files go straight to private storage through the existing upload route; the
 * screen has no file manager. Earlier conversations are listed in the
 * sidebar, and each reopens with its messages and cards.
 */
export function ChatDashboard({
  firstName,
  claimRequestId,
  initialCase = null,
  initialItems,
  startServiceId = null,
  initialDraft = null,
  costProfile = null,
  history = [],
  gmailConnected = false,
  signerName = null,
  emailConnection = null,
  emailCallback = null,
  services,
}: ChatDashboardProps) {
  const { locale, t } = useLanguage()
  const router = useRouter()
  const copy = t.chat
  const [callbackNotice, setCallbackNotice] = useState<EmailCallbackNotice | null>(() => emailCallbackNotice(emailCallback))
  const [state, dispatch] = useReducer(chatReducer, initialChatState, (empty) => {
    if (initialItems?.length) return { items: initialItems }
    // The tax service chosen in onboarding opens as the tax assistant itself, not as a task note.
    if (startServiceId === "steuer") return { items: [{ id: "service-steuer", kind: "service" as const, service: "steuer" as const }] }
    const task = startServiceId ? getFirstTask(startServiceId, locale) : null
    if (!task) return empty
    const taskItem: TaskItem = {
      id: `task-${task.serviceId}`,
      kind: "task",
      serviceId: task.serviceId,
      initialMessage: task.initialMessage,
      neededData: task.neededData,
      uploadKind: task.uploadKind,
      phase: "prompt",
      filename: null,
      documentId: null,
      fields: null,
      holderName: null,
      holderDiffers: false,
      holderAcknowledged: false,
      failure: null,
    }
    return { items: [taskItem] }
  })
  const [draft, setDraft] = useState(initialDraft ?? "")
  const [sending, setSending] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [currentCaseId, setCurrentCaseId] = useState<string | null>(initialCase?.id ?? null)
  const [savedContract, setSavedContract] = useState<EditableContractFields | null>(null)
  const caseIdRef = useRef<string | null>(initialCase?.id ?? null)
  const serviceIdRef = useRef<string | null>(startServiceId)
  /** An e-mail request still missing its content; the next message completes it. */
  const emailRequestRef = useRef<string | null>(null)
  const openOffer = useRef<OpenOffer | null>(null)
  const taskTargetRef = useRef<string | null>(null)
  const documentFilesRef = useRef<Map<string, File>>(new Map())
  const counter = useRef(0)
  const endRef = useRef<HTMLDivElement | null>(null)
  const claimStatus = useClaimRequest(claimRequestId, locale)
  const [conversations, setConversations] = useState(history)
  /** Words a conversation opened from here is listed under. */
  const titleRef = useRef("")
  /** Saves run one after another, and anything that needs the case waits for them. */
  const saving = useRef<Promise<void>>(Promise.resolve())
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const publishHistory = useShellHistory()
  const removeConversation = useCallback(async (id: string) => {
    if (!(await hideConversation(id).catch(() => false))) return false
    // The open conversation was removed: start a new one, with nothing carried over.
    if (id === caseIdRef.current) window.location.assign(localizedPath("/dashboard", locale))
    else setConversations((list) => list.filter((entry) => entry.id !== id))
    return true
  }, [locale])
  useEffect(() => {
    publishHistory?.({ items: conversations, activeId: currentCaseId, remove: removeConversation })
    return () => publishHistory?.(null)
  }, [publishHistory, conversations, currentCaseId, removeConversation])
  useEffect(() => {
    const box = composerRef.current
    if (!box) return
    box.style.height = "auto"
    box.style.height = `${Math.min(box.scrollHeight, window.innerHeight * 0.4)}px`
  }, [draft])
  const connection: ChatEmailConnection = emailConnection ?? {
    connected: gmailConnected,
    email: null,
    available: true,
    reconnectRequired: false,
    unavailableReason: null,
  }
  const connectHref = `/api/integrations/google/connect?returnTo=${encodeURIComponent(
    currentCaseId
      ? `/${locale}/dashboard?case=${currentCaseId}`
      : startServiceId
        ? `/${locale}/dashboard?start=${startServiceId}`
        : `/${locale}/dashboard`,
  )}`

  /** Keeps the conversation across a reload: the case id goes into the address (no navigation). */
  const rememberCase = (id: string) => {
    caseIdRef.current = id
    setCurrentCaseId(id)
    const title = titleRef.current || initialCase?.title || t.chat.history.new
    setConversations((list) => (list.some((entry) => entry.id === id) ? list : [{ id, title, at: new Date().toISOString() }, ...list]))
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.get("case") !== id) {
        url.searchParams.set("case", id)
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    } catch {
      // The address is only a convenience; the conversation itself is stored server-side.
    }
  }

  useEffect(() => {
    if (!startServiceId) return
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has("start")) {
        url.searchParams.delete("start")
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    } catch {
      // The address is only a convenience.
    }
  }, [startServiceId])

  useEffect(() => {
    try {
      const url = new URL(window.location.href)
      const status = url.searchParams.get("email")
      const error = url.searchParams.get("email_error")
      if (!status && !error) return
      const notice = emailCallbackNotice({ status, error })
      if (notice) setCallbackNotice(notice)
      url.searchParams.delete("email")
      url.searchParams.delete("email_error")
      router.replace(`${url.pathname}${url.search}${url.hash}`)
    } catch {
      // The address is only a convenience; the card is already shown from the server props.
    }
  }, [router])

  const nextId = () => `item-${(counter.current += 1)}`


  /** Stores what no other route stores, so the conversation reopens complete. */
  function keep(card: ChatCard, title: string) {
    titleRef.current ||= title.slice(0, 60)
    saving.current = saving.current.then(async () => {
      try {
        const response = await fetch("/api/horizon/chat/card", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ card, title: title.slice(0, 200), locale, ...(caseIdRef.current ? { caseId: caseIdRef.current } : {}) }),
        })
        const payload = asJson(await response.json().catch(() => null))
        if (typeof payload.caseId === "string") rememberCase(payload.caseId)
      } catch {
        // The screen keeps it; only the reload would miss it.
      }
    })
  }
  const keepText = (text: string) => keep({ kind: "user", id: `msg-${crypto.randomUUID()}`, text }, text)
  const add = useCallback((item: ChatItem) => dispatch({ type: "add", item }), [])
  const say = useCallback((text: string) => add({ id: nextId(), kind: "assistant", text }), [add])
  const errorText = (code: unknown) =>
    typeof code === "string" && code in copy.errors ? copy.errors[code as keyof typeof copy.errors] : copy.errors.generic

  const name = typeof firstName === "string" && firstName.trim() ? firstName.trim() : null
  const busy = sending || state.items.some(
    (item) =>
      (item.kind === "letter" && (item.phase === "uploading" || item.phase === "reading")) ||
      (item.kind === "document" && (item.phase === "uploading" || item.phase === "reading")) ||
      (item.kind === "task" && (item.phase === "uploading" || item.phase === "reading")),
  )

  async function attachToCase(file: File): Promise<string | null> {
    await saving.current
    titleRef.current ||= file.name
    const form = new FormData()
    form.append("file", file)
    form.append("kind", file.type === "application/pdf" ? "pdf" : "photo")
    form.append("locale", locale)
    if (caseIdRef.current) form.append("caseId", caseIdRef.current)
    if (startServiceId) form.append("serviceId", startServiceId)
    form.append("title", file.name)
    const url = `/api/horizon/cases/${caseIdRef.current ?? "new"}/documents`
    const response = await fetch(url, { method: "POST", body: form })
    const payload = asJson(await response.json().catch(() => null))
    if (response.ok && payload.ok === true && typeof payload.caseId === "string") {
      rememberCase(payload.caseId)
      return payload.caseId
    }
    return typeof payload.caseId === "string" ? payload.caseId : null
  }

  async function routeDocumentItem(id: string, file: File, documentId: string, kind?: DocumentKind) {
    dispatch({
      type: "patch_document",
      id,
      patch: { documentId, phase: "reading", failure: null, result: null, ...(kind ? { documentKind: kind } : {}) },
    })
    try {
      const outcome = await routeDocument({
        file,
        documentId,
        locale,
        caseId: caseIdRef.current,
        serviceId: startServiceId,
        kind,
        attach: kind
          ? undefined
          : async (input) => {
              const caseId = await attachToCase(input.file)
              return { ok: Boolean(caseId), caseId: caseId ?? undefined, error: caseId ? null : "UPLOAD_FAILED" }
            },
      })
      if (outcome.caseId) rememberCase(outcome.caseId)
      if (!outcome.ok) {
        dispatch({ type: "patch_document", id, patch: { phase: "failed", failure: outcome.code, documentKind: outcome.kind } })
        return
      }
      dispatch({ type: "patch_document", id, patch: { phase: "ready", documentKind: outcome.kind, result: outcome.data, failure: null } })
      // An explained letter is filed by its own route; every other result is kept here.
      if (outcome.data.type !== "letter") keep({ kind: "document", id: `document-${documentId}-${outcome.kind}`, filename: file.name, documentId, documentKind: outcome.kind, result: outcome.data }, file.name)
    } catch {
      dispatch({ type: "patch_document", id, patch: { phase: "failed", failure: "unavailable" } })
    }
  }

  async function sendFile(file: File, pasted?: { recipient: string | null; shown: boolean }) {
    const id = nextId()
    documentFilesRef.current.set(id, file)
    add({ id, kind: "document", recipient: pasted?.recipient ?? null, pasted: pasted?.shown ?? false, filename: file.name, documentId: null, phase: "uploading", documentKind: null, result: null, failure: null, uploadCode: null })
    try {
      const form = new FormData()
      form.append("file", file)
      const upload = await fetch("/api/documents/upload", { method: "POST", body: form })
      const uploaded = asJson(await upload.json().catch(() => null))
      const document = asJson(uploaded.document)
      if (!upload.ok || typeof document.id !== "string") {
        dispatch({ type: "patch_document", id, patch: { phase: "failed", failure: "upload", uploadCode: typeof uploaded.code === "string" ? uploaded.code : null } })
        return
      }
      // The wording of a letter is a letter, whatever words it uses; a file is classified first.
      await routeDocumentItem(id, file, document.id, pasted ? "letter" : undefined)
    } catch {
      dispatch({ type: "patch_document", id, patch: { phase: "failed", failure: "unavailable" } })
    }
  }

  // What was shared to the app from another one: a text waits in the message box
  // for the user to send, a picture or PDF is read like an attached one.
  const takingShare = useRef(false)
  useEffect(() => {
    if (takingShare.current) return
    takingShare.current = true
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.get("share") === "failed") {
        say(copy.shareFailed)
        url.searchParams.delete("share")
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    } catch {
      // The address is only a convenience.
    }
    void takeSharedContent().then(async (shared) => {
      if (!shared) return
      if (shared.text) setDraft((current) => [current, shared.text].filter(Boolean).join("\n"))
      for (const file of shared.files) await sendFile(file)
    })
    // Once, when the chat opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function rerouteDocument(id: string, kind: DocumentKind) {
    const file = documentFilesRef.current.get(id)
    const item = state.items.find((entry): entry is DocumentItem => entry.kind === "document" && entry.id === id)
    if (!file || !item?.documentId) return
    await routeDocumentItem(id, file, item.documentId, kind)
  }

  async function uploadContractTask(taskId: string, file: File) {
    dispatch({
      type: "patch_task",
      id: taskId,
      patch: { phase: "uploading", filename: file.name, failure: null, fields: null, holderDiffers: false, holderName: null, holderAcknowledged: false },
    })
    try {
      const form = new FormData()
      form.append("file", file)
      const upload = await fetch("/api/documents/upload", { method: "POST", body: form })
      const uploaded = asJson(await upload.json().catch(() => null))
      const document = asJson(uploaded.document)
      if (!upload.ok || typeof document.id !== "string") {
        dispatch({ type: "patch_task", id: taskId, patch: { phase: "failed", failure: "upload" } })
        return
      }
      dispatch({ type: "patch_task", id: taskId, patch: { phase: "reading", documentId: document.id } })
      await attachToCase(file)
      const response = await fetch("/api/horizon/onboarding/contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: document.id,
          locale,
          ...(caseIdRef.current ? { caseId: caseIdRef.current } : {}),
        }),
      })
      const payload = asJson(await response.json().catch(() => null))
      if (response.ok && payload.status === "ready" && typeof payload.caseId === "string") {
        rememberCase(payload.caseId)
        const fields = asJson(payload.fields)
        const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null)
        dispatch({
          type: "patch_task",
          id: taskId,
          patch: {
            phase: "ready",
            documentId: document.id,
            fields: {
              provider: text(fields.provider),
              contractNumber: text(fields.contractNumber),
              customerName: text(fields.customerName),
              startDate: text(fields.startDate),
              endDate: text(fields.endDate),
              noticePeriod: text(fields.noticePeriod),
              cancellationDeadline: text(fields.cancellationDeadline),
            },
            holderName: text(payload.holderName),
            holderDiffers: payload.holderDiffers === true,
          },
        })
        return
      }
      if (typeof payload.caseId === "string") rememberCase(payload.caseId)
      dispatch({ type: "patch_task", id: taskId, patch: { phase: "failed", failure: typeof payload.code === "string" ? payload.code : "failed" } })
    } catch {
      dispatch({ type: "patch_task", id: taskId, patch: { phase: "failed", failure: "failed" } })
    }
  }

  async function sendScan(pages: ScanPage[]) {
    setScanning(false)
    const taskId = taskTargetRef.current
    taskTargetRef.current = null
    if (pages.length === 0) return
    try {
      const day = new Date().toISOString().slice(0, 10)
      const file = await scanPagesToPdf(pages, `scan-${day}.pdf`)
      if (taskId) await uploadContractTask(taskId, file)
      else await sendFile(file)
    } catch {
      say(copy.errors.generic)
    }
  }

  /** One turn to the chat route. Returns whether the engine took it, or the server wants data first. */
  async function postTurn(message: string, clientTurnId: string, options: { fields?: Record<string, string>; missingId?: string } = {}) {
    try {
      await saving.current
      titleRef.current ||= message.slice(0, 60)
      const serviceId = caseIdRef.current ? null : serviceIdRef.current
      serviceIdRef.current = null
      const response = await fetch("/api/horizon/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          locale,
          clientTurnId,
          ...(serviceId ? { serviceId } : {}),
          ...(caseIdRef.current ? { caseId: caseIdRef.current } : {}),
          ...(options.fields ? { fields: options.fields } : {}),
        }),
      })
      const payload = asJson(await response.json().catch(() => null))
      if (response.ok && typeof payload.caseId === "string" && payload.status === "missing_fields") {
        rememberCase(payload.caseId)
        const keys = Array.isArray(payload.fields)
          ? payload.fields.map((field) => asJson(field).key).filter((key): key is string => typeof key === "string")
          : []
        if (options.missingId) dispatch({ type: "patch_missing", id: options.missingId, patch: { keys, busy: false } })
        else add({ id: `missing-${clientTurnId}`, kind: "missing", caseId: payload.caseId, message, clientTurnId, keys, busy: false, done: false })
        return "missing" as const
      }
      const run = asJson(payload.run)
      if (!response.ok || typeof run.id !== "string" || typeof payload.caseId !== "string") {
        // A conversation that is gone is dropped, so the next message opens a fresh one.
        if (payload.code === "CASE_NOT_FOUND") caseIdRef.current = null
        // The message was filed in a case before the engine failed: keep that
        // conversation so "try again" continues it instead of opening a new one.
        else if (typeof payload.caseId === "string") rememberCase(payload.caseId)
        say(errorText(payload.code))
        return "error" as const
      }
      rememberCase(payload.caseId)
      if (payload.messageFiled === false) say(copy.notFiled)
      // A plain question is approved and answered by the server: show the answer, not a task card.
      // Without a stored answer (or for any other status) the card stays, so nothing is lost.
      if (run.status === "completed" && (await refreshRun(run.id))) return "answered" as const
      add({ id: `run-${run.id}`, kind: "run", runId: run.id, caseId: payload.caseId, status: String(run.status ?? "queued"), busy: false })
      return "run" as const
    } catch {
      say(copy.errors.generic)
      return "error" as const
    }
  }

  /** Writes the e-mail the person asked for and shows it with recipient, text and one send button. */
  async function writeEmail(request: string, to: string | null, context: string | null) {
    const id = nextId()
    add({ id, kind: "email", phase: "writing", to, letter: null, failure: null })
    try {
      await saving.current
      titleRef.current ||= request.slice(0, 60)
      const letter = await requestLetter({ description: request, recipient: "Other", locale, caseId: caseIdRef.current, context })
      if ("error" in letter || !letter.german.trim()) {
        dispatch({ type: "patch_email", id, patch: { phase: "failed", failure: ("error" in letter && letter.code) || "generic" } })
        return
      }
      if (letter.caseId) rememberCase(letter.caseId)
      dispatch({ type: "patch_email", id, patch: { phase: "ready", sourceId: letter.messageId ?? null, letter: { german: letter.german, bulgarian: letter.bulgarian, subject: letter.subject, check: letter.check } } })
    } catch {
      dispatch({ type: "patch_email", id, patch: { phase: "failed", failure: "generic" } })
    }
  }

  /** Opens a service inside the conversation; one that is already open moves down instead of starting over. */
  function openService(service: ChatService, search?: ServiceIntent["search"]) {
    // A new job search replaces the words of the one before it; everything else keeps what was typed.
    const id = service === "jobs" ? `service-jobs-${search?.what ?? ""}-${search?.where ?? ""}` : `service-${service}`
    if (state.items.some((item) => item.id === id)) dispatch({ type: "raise", id })
    else {
      add({ id, kind: "service", service, search })
      keep({ kind: "service", id, service, ...(search ? { search } : {}) }, SERVICE_LABELS[service][locale])
    }
  }

  async function sendText(text: string) {
    const message = text.trim()
    if (!message || sending) return
    setSending(true)
    setDraft("")
    // The answer to "what should the e-mail say?" belongs to the request before it.
    const asked = emailRequestRef.current
    emailRequestRef.current = null
    const context = conversationContext(state.items)
    const request = asked ? `${asked}\n${message}` : message
    const turn = detectLetterTurn(request, { hasContext: Boolean(asked || context) })
    const long = message.length > MAX_CHAT_MESSAGE
    if (turn?.kind === "email") {
      add({ id: nextId(), kind: "user", text: message })
      if (turn.complete) await writeEmail(request, turn.to, context)
      else {
        emailRequestRef.current = message
        say(copy.emailAsk)
      }
      setSending(false)
      return
    }
    if (turn || long) {
      // A pasted letter goes the way an uploaded letter goes: as a PDF made from the text.
      if (!long) {
        add({ id: nextId(), kind: "user", text: message })
        keepText(message)
      }
      try {
        const response = await fetch("/api/documents/text-to-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: message }),
        })
        if (!response.ok) throw new Error("PDF_FAILED")
        const blob = await response.blob()
        await sendFile(new File([blob], "brief.pdf", { type: "application/pdf" }), turn ? { recipient: turn.to, shown: !long } : undefined)
      } catch {
        say(long ? copy.errors.tooLong : copy.errors.generic)
      } finally {
        setSending(false)
      }
      return
    }
    add({ id: nextId(), kind: "user", text: message })
    // "Вторият": the answer to the times the office offered. It is the yes for the call that confirms one.
    const offered = openOffer.current ?? latestOffer(state.items)
    const chosen = offered ? matchOffer(message, offered.report.offers) : null
    if (offered && chosen) {
      keepText(message)
      const result = await chooseOfferedTime({ caseId: offered.caseId, callId: offered.report.callId, choice: { date: chosen.date, time: chosen.time }, locale }).catch(() => null)
      if (result?.status === "started") {
        openOffer.current = null
        add({ id: nextId(), kind: "phone", card: { step: "calling", caseId: result.caseId, call: result.call } })
      } else say(t.phoneCall.problems[result?.status ?? "not_saved"])
      setSending(false)
      return
    }
    // "Обади се на…": the phone consultant takes it. Where it is not running, the message is answered as before.
    if (detectPhoneTask(message)) {
      const preview = await preparePhoneCall({ task: message, caseId: caseIdRef.current }).catch(() => null)
      if (preview) {
        keepText(message)
        add({ id: nextId(), kind: "phone", card: { step: "ask", task: message, preview } })
        setSending(false)
        return
      }
    }
    // Job search, CV, benefits, Kindergeld, tax, forum…: open the service here instead of a general answer.
    const intent = detectServiceIntent(message)
    if (intent) {
      keepText(message)
      openService(intent.service, intent.search)
      setSending(false)
      return
    }
    try {
      const outcome = await postTurn(message, crypto.randomUUID())
      // A letter is explained from the document itself: point at the upload buttons right away
      // (a model answer already does that, so only when the task is still waiting).
      if (outcome === "run" && mentionsLetter(message) && message.length < PASTED_LETTER_CHARS) say(copy.letterHint)
    } finally {
      setSending(false)
    }
  }

  /** The answers resend the same turn, so the message and the run stay one and the same. */
  async function answerMissing(item: MissingItem, values: Record<string, string>) {
    dispatch({ type: "patch_missing", id: item.id, patch: { busy: true } })
    const outcome = await postTurn(item.message, item.clientTurnId, { fields: values, missingId: item.id })
    if (outcome === "run" || outcome === "answered") dispatch({ type: "patch_missing", id: item.id, patch: { busy: false, done: true } })
    else if (outcome === "error") dispatch({ type: "patch_missing", id: item.id, patch: { busy: false } })
  }

  /** Checks the run and shows its stored answer. Returns whether an answer is on screen. */
  const refreshRun = useCallback(async (runId: string): Promise<boolean> => {
    let answered = false
    try {
      const response = await fetch(`/api/horizon/agent-runs/${runId}`, { cache: "no-store" })
      if (!response.ok) return false
      const body = asJson(await response.json().catch(() => null))
      const run = asJson(body.run)
      // The answer text comes with the run; the id makes it appear once however often this runs.
      if (Array.isArray(body.answers)) {
        for (const answer of body.answers) {
          const { id, text } = asJson(answer)
          if (typeof id === "string" && typeof text === "string") {
            dispatch({ type: "add", item: { id: `answer-${id}`, kind: "assistant", text } })
            answered = true
          }
        }
      }
      if (typeof run.status === "string") dispatch({ type: "set_run", runId, patch: { status: run.status, busy: false } })
    } catch {
      // The next check tries again; the shown status stays as it was.
    }
    return answered
  }, [])

  async function decide(runId: string, decision: "approve" | "reject") {
    dispatch({ type: "set_run", runId, patch: { busy: true } })
    try {
      const response = await fetch(`/api/horizon/agent-runs/${runId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      })
      const payload = asJson(await response.json().catch(() => null))
      const run = asJson(payload.run)
      if (response.ok && typeof run.status === "string") {
        dispatch({ type: "set_run", runId, patch: { status: run.status, busy: false } })
        // An approval answers in the same request: fetch the stored answer text.
        if (decision === "approve" && run.status === "completed") void refreshRun(runId)
        return
      }
      dispatch({ type: "set_run", runId, patch: { busy: false } })
      // A run that is no longer waiting is refreshed so the buttons disappear.
      if (response.status === 409) void refreshRun(runId)
      else say(errorText(payload.code))
    } catch {
      dispatch({ type: "set_run", runId, patch: { busy: false } })
      say(copy.errors.generic)
    }
  }

  // While the engine may still change a run on its own, keep the status current.
  const activeRuns = state.items.filter((item) => item.kind === "run" && isRunActive(item.status)).map((item) => (item as Extract<ChatItem, { kind: "run" }>).runId)
  const activeKey = activeRuns.join(",")
  useEffect(() => {
    if (!activeKey) return
    const ids = activeKey.split(",")
    const timer = window.setInterval(() => ids.forEach((runId) => void refreshRun(runId)), POLL_MS)
    return () => window.clearInterval(timer)
  }, [activeKey, refreshRun])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" })
  }, [state.items.length])

  if (scanning) {
    return (
      <DocumentScanner
        copy={{ ...scannerCopy[locale], cameraTitle: t.uploadEntry.label }}
        persist={false}
        onComplete={(pages) => void sendScan(pages)}
        onClose={() => {
          taskTargetRef.current = null
          setScanning(false)
        }}
      />
    )
  }

  const iconButton = "disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none size-11 min-h-11 shrink-0 cursor-pointer px-0"

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-3">
      <h1 className="sr-only">{name ? `${t.dashboard.greeting}, ${name}` : t.dashboard.greeting}</h1>
      <p className="sr-only">{copy.welcome}</p>
      <div className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1", state.items.length === 0 && "[&>:first-child]:mt-auto [&>:last-child]:mb-auto")}>
      {state.items.length === 0 ? (
        <p aria-hidden="true" className="text-center text-2xl font-semibold tracking-tight text-[color:var(--text)]">{name ? `${t.dashboard.greeting}, ${name}` : t.dashboard.greeting}</p>
      ) : null}

      {initialCase ? (
        <Link
          href={localizedPath(`/guide/${initialCase.id}`, locale)}
          className={cn(glassSurface, "inline-flex min-h-11 max-w-full items-center gap-2 self-start rounded-full px-4 text-sm font-medium text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none")}
        >
          <span className="truncate">{copy.caseLabel.replace("{title}", initialCase.title)}</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}

      {claimStatus ? (
        <p role="status" className={cn(glassSurface, "rounded-[var(--radius)] px-4 py-3 text-sm text-[color:var(--text)]")}>
          {claimStatus}
        </p>
      ) : null}

      {state.items.length === 0 ? (
        <UploadEntry
          disabled={busy}
          onFile={(file) => void sendFile(file)}
          onScan={() => setScanning(true)}
          className={cn(glassSurface, "flex min-h-24 w-full cursor-pointer items-center gap-4 rounded-[var(--radius)] p-4 text-left text-[color:var(--text)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none")}
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white" aria-hidden="true">
            <ScanLine className="size-7" />
          </span>
          <span className="min-w-0 flex-1 text-base font-semibold leading-snug text-balance">{t.uploadEntry.label}</span>
        </UploadEntry>
      ) : null}

      <section role="log" aria-label={copy.logLabel} aria-live="polite" className="flex flex-col gap-5">
        {callbackNotice ? <EmailCallbackCard notice={callbackNotice} email={connection.email} connectHref={connectHref} /> : null}
        {state.items.map((item) => (
          <ChatBubble
            key={item.id}
            item={item}
            gmailConnected={connection.connected}
            signerName={signerName}
            emailConnection={connection}
            connectHref={connectHref}
            onDecide={decide}
            onRefresh={refreshRun}
            onAnswer={answerMissing}
            getCaseId={() => caseIdRef.current}
            onCaseId={rememberCase}
            onReport={(caseId, report) => {
              openOffer.current = report.offers.length ? { caseId, report } : null
            }}
            costProfile={costProfile}
            savedContract={savedContract}
            onContractSaved={setSavedContract}
            onDocumentReroute={(id, kind) => void rerouteDocument(id, kind)}
            onDocumentFile={(file) => void sendFile(file)}
            onService={openService}
            services={services}
            onDocumentScan={() => setScanning(true)}
            onContractFile={(taskId, file) => void uploadContractTask(taskId, file)}
            onTaskScan={(taskId) => {
              taskTargetRef.current = taskId
              setScanning(true)
            }}
            onTaskAcknowledge={(taskId) => dispatch({ type: "patch_task", id: taskId, patch: { holderAcknowledged: true } })}
          />
        ))}
        {sending ? (
          <p role="status" className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text-muted)]")}>
            {copy.thinking}
          </p>
        ) : null}
        <div ref={endRef} />
      </section>

      {/* Suggestions scroll with the greeting, so on a phone they never squeeze the message box. */}
      {state.items.length === 0 ? (
        <div className="flex flex-wrap justify-center gap-2">
          <PillButton
            variant="glass"
            icon={Send}
            disabled={busy}
            onClick={() => {
              // The next message says what the e-mail is about; it is written and sent here.
              emailRequestRef.current = copy.chips.send
              say(copy.emailAsk)
            }}
          >
            {copy.chips.send}
          </PillButton>
          {(["deadline", "contract"] as const).map((key) => (
            <PillButton key={key} variant="glass" disabled={busy} onClick={() => void sendText(copy.chipPrompts[key])}>
              {copy.chips[key]}
            </PillButton>
          ))}
          {(services?.voiceScripts.length ? CHAT_SERVICE_CHIPS : CHAT_SERVICE_CHIPS.filter((service) => service !== "voice")).map((service) => (
            <PillButton key={service} variant="glass" onClick={() => openService(service)}>
              {SERVICE_LABELS[service][locale]}
            </PillButton>
          ))}
        </div>
      ) : null}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          void sendText(draft)
        }}
        className="flex shrink-0 flex-col gap-2"
      >
        <div className="flex flex-col gap-1 rounded-3xl border border-[color:var(--field-border)] bg-[var(--field)] p-2 focus-within:border-[color:var(--text)]">
          <textarea
            ref={composerRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void sendText(draft)
              }
            }}
            aria-label={copy.inputLabel}
            placeholder={copy.placeholder}
            maxLength={MAX_PASTED_CHARS}
            rows={1}
            className="max-h-[40dvh] min-h-12 w-full resize-none border-0 bg-transparent px-2 py-2 text-base text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
          <UploadEntry
            disabled={busy}
            onFile={(file) => void sendFile(file)}
            onScan={() => setScanning(true)}
            className={pillClassName("accent", iconButton)}
          >
            <Paperclip className="size-5" aria-hidden="true" />
          </UploadEntry>
          <PillButton type="submit" variant="accent" icon={SendHorizontal} disabled={busy || !draft.trim()} className="shrink-0 border border-[color:var(--field-border)] px-4 disabled:bg-[var(--field)] disabled:text-[color:var(--text-muted)] disabled:opacity-100" aria-label={copy.send}>
            <span className="max-sm:sr-only">{copy.send}</span>
          </PillButton>
          </div>
        </div>
      </form>

    </div>
  )
}

function ChatBubble({
  item,
  gmailConnected,
  signerName,
  emailConnection,
  connectHref,
  onDecide,
  onRefresh,
  onAnswer,
  getCaseId,
  onCaseId,
  onReport,
  costProfile,
  savedContract,
  onContractSaved,
  onDocumentReroute,
  onDocumentFile,
  onService,
  services,
  onDocumentScan,
  onContractFile,
  onTaskScan,
  onTaskAcknowledge,
}: {
  item: ChatItem
  gmailConnected: boolean
  signerName: string | null
  emailConnection: ChatEmailConnection
  connectHref: string
  onDecide: (runId: string, decision: "approve" | "reject") => void
  onRefresh: (runId: string) => void
  onAnswer: (item: MissingItem, values: Record<string, string>) => void
  getCaseId: () => string | null
  onCaseId: (caseId: string) => void
  onReport: (caseId: string, report: PhoneReportView) => void
  costProfile: CostProfilePrefill | null
  savedContract: EditableContractFields | null
  onContractSaved: (fields: EditableContractFields) => void
  onDocumentReroute: (id: string, kind: DocumentKind) => void
  onDocumentFile: (file: File) => void
  onService: (service: ChatService) => void
  services?: ChatServiceContext
  onDocumentScan: () => void
  onContractFile: (taskId: string, file: File) => void
  onTaskScan: (taskId: string) => void
  onTaskAcknowledge: (taskId: string) => void
}) {
  const { locale, t } = useLanguage()
  const copy = t.chat

  if (item.kind === "user") {
    return (
      <p className="max-w-[85%] self-end rounded-3xl bg-[var(--chip-hover)] px-4 py-3 text-base whitespace-pre-wrap text-[color:var(--text)]">
        {item.text}
      </p>
    )
  }

  if (item.kind === "assistant") {
    return (
      <p className="text-base leading-7 whitespace-pre-wrap text-[color:var(--text)]">
        {renderBold(item.text)}
      </p>
    )
  }

  if (item.kind === "reply") return <OfficeReplyCard caseId={item.caseId} messageId={item.messageId} reply={item.reply} reading={item.reading} sent={item.sent} gmailConnected={gmailConnected} signerName={signerName} />

  if (item.kind === "followup") return <FollowUpCard caseId={item.caseId} sourceId={item.sourceId} to={item.to} sentOn={item.sentOn} gmailConnected={gmailConnected} signerName={signerName} />

  if (item.kind === "phone") return <PhoneCallCard start={item.card} onCaseId={onCaseId} onReport={onReport} className="max-w-[95%] self-start rounded-bl-md" />

  if (item.kind === "service") return <ServiceCard service={item.service} restored={item.restored} search={item.search} context={services} onOpen={onService} />

  if (item.kind === "task") {
    return (
      <TaskCard
        item={item}
        emailConnection={emailConnection}
        connectHref={connectHref}
        getCaseId={getCaseId}
        onCaseId={onCaseId}
        costProfile={costProfile}
        savedContract={savedContract}
        onContractSaved={onContractSaved}
        onDocumentFile={onDocumentFile}
        onDocumentScan={onDocumentScan}
        onFile={onContractFile}
        onScan={onTaskScan}
        onAcknowledge={onTaskAcknowledge}
      />
    )
  }

  if (item.kind === "document") {
    return (
      <DocumentCard
        item={item}
        gmailConnected={gmailConnected}
        signerName={signerName}
        connectHref={connectHref}
        getCaseId={getCaseId}
        onContractSaved={onContractSaved}
        onReroute={onDocumentReroute}
        onService={onService}
      />
    )
  }

  if (item.kind === "letter") {
    const explainer = t.letterExplainer
    const label = copy.letter.fileLabel.replace("{name}", item.filename)
    return (
      <div className="flex flex-col gap-2">
        <p className="max-w-[85%] self-end rounded-3xl bg-[var(--chip-hover)] px-4 py-3 text-sm break-all text-[color:var(--text)]">{label}</p>
        {item.phase === "uploading" || item.phase === "reading" ? (
          <p className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text)]")}>
            {item.phase === "uploading" ? copy.letter.uploading : copy.letter.reading}
          </p>
        ) : null}
        {item.phase === "failed" ? (
          <p role="alert" className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text)]")}>
            {item.failure === "upload"
              ? t.letterInbox.errors[(item.uploadCode ?? "") as keyof typeof t.letterInbox.errors] ?? t.letterInbox.errors.generic
              : item.failure === "no_text" ? explainer.noText
                : item.failure === "too_many_pages" ? explainer.tooManyPages
                  : item.failure === "rate_limited" ? explainer.rateLimited
                    : explainer.unavailable}
          </p>
        ) : null}
        {item.phase === "ready" && item.result && item.documentId ? <LetterAnswer result={item.result} documentId={item.documentId} gmailConnected={gmailConnected} signerName={signerName} suggestedRecipient={item.suggestedRecipient ?? null} caseId={getCaseId()} sent={item.sent} /> : null}
      </div>
    )
  }

  if (item.kind === "email") return <EmailCard item={item} gmailConnected={gmailConnected} caseId={getCaseId()} />

  if (item.kind === "missing") return <MissingFields item={item} onAnswer={onAnswer} />

  const status = item.status as keyof typeof copy.run.status
  const waiting = item.status === "awaiting_approval" || item.status === "paused"
  return (
    <GlassCard hover={false} className="max-w-[90%] space-y-3 self-start rounded-bl-md p-4">
      <p className="text-sm text-[color:var(--text)]">{copy.run.created}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={item.status === "completed" ? "positive" : item.status === "failed" || item.status === "dead_letter" ? "negative" : "accent"}>
          {copy.run.status[status] ?? item.status}
        </Badge>
        {isRunActive(item.status) ? (
          <button
            type="button"
            onClick={() => onRefresh(item.runId)}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[color:var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {copy.run.refresh}
          </button>
        ) : null}
      </div>
      {waiting ? (
        <>
          <p className="text-xs text-[color:var(--text-muted)]">{copy.run.approveHint}</p>
          <div className="flex flex-wrap gap-2">
            <PillButton variant="accent" icon={Check} disabled={item.busy} onClick={() => onDecide(item.runId, "approve")}>{copy.run.approve}</PillButton>
            <PillButton variant="glass" icon={X} disabled={item.busy} onClick={() => onDecide(item.runId, "reject")}>{copy.run.reject}</PillButton>
          </div>
        </>
      ) : null}
      {item.status === "failed" || item.status === "dead_letter" ? (
        <p role="alert" className="text-xs text-[color:var(--text-muted)]">{copy.run.failedHint}</p>
      ) : null}
      {item.status === "completed" ? (
        <>
          <p className="text-xs text-[color:var(--text-muted)]">{copy.run.doneHint}</p>
          <PillButton variant="glass" href={localizedPath(`/guide/${item.caseId}`, locale)} icon={ArrowRight}>{copy.run.openCase}</PillButton>
        </>
      ) : null}
    </GlassCard>
  )
}

/** The onboarding first task: asks for its data, runs the existing upload/scanner and shows what was found. */
function TaskCard({
  item,
  emailConnection,
  connectHref,
  getCaseId,
  onCaseId,
  costProfile,
  savedContract,
  onContractSaved,
  onDocumentFile,
  onDocumentScan,
  onFile,
  onScan,
  onAcknowledge,
}: {
  item: TaskItem
  emailConnection: ChatEmailConnection
  connectHref: string
  getCaseId: () => string | null
  onCaseId: (caseId: string) => void
  costProfile: CostProfilePrefill | null
  savedContract: EditableContractFields | null
  onContractSaved: (fields: EditableContractFields) => void
  onDocumentFile: (file: File) => void
  onDocumentScan: () => void
  onFile: (taskId: string, file: File) => void
  onScan: (taskId: string) => void
  onAcknowledge: (taskId: string) => void
}) {
  const { locale, t } = useLanguage()
  const ui = firstTaskUiCopy[locale]
  const copy = t.chat
  if (item.serviceId === "email-generator") {
    return <EmailGeneratorTask item={item} getCaseId={getCaseId} onCaseId={onCaseId} />
  }
  if (item.serviceId === "email") {
    return <EmailConnectTask item={item} connection={emailConnection} connectHref={connectHref} />
  }
  if (item.serviceId === "documents" || item.serviceId === "inkasso") {
    return <DocumentsTaskCard item={item} onFile={onDocumentFile} onScan={onDocumentScan} />
  }
  if (item.serviceId === "kosten-senken") {
    return <CostReductionCard profile={costProfile} savedContract={savedContract} onCaseId={onCaseId} />
  }
  const isContract = item.uploadKind === "contract"

  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">{ui.taskEyebrow}</p>
      <p className="text-sm font-medium text-[color:var(--text)]">{item.initialMessage}</p>
      <div>
        <p className="text-xs font-semibold text-[color:var(--text-muted)]">{ui.neededLabel}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {item.neededData.map((entry) => (
            <li key={entry} className="rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-2.5 py-1 text-xs text-[color:var(--text)]">
              {entry}
            </li>
          ))}
        </ul>
      </div>
      {isContract ? (
        <>
          {item.phase === "prompt" || item.phase === "failed" ? (
            <UploadEntry
              onScan={() => onScan(item.id)}
              onFile={(file) => onFile(item.id, file)}
              className={pillClassName("accent", "min-h-11 cursor-pointer text-sm disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none")}
            >
              <FileText className="size-4" aria-hidden="true" />
              {t.uploadEntry.label}
            </UploadEntry>
          ) : null}
          {item.phase === "uploading" || item.phase === "reading" ? (
            <p role="status" className={cn(glassSurface, "rounded-[var(--radius)] px-3 py-2 text-sm text-[color:var(--text-muted)]")}>
              {item.phase === "reading" ? ui.analysing : copy.letter.uploading}
            </p>
          ) : null}
          {item.phase === "failed" ? (
            <p role="alert" className="text-sm text-destructive">{ui.uploadFailed}</p>
          ) : null}
          {item.phase === "ready" && item.fields ? (
            <ContractWorkflowCard
              key={item.documentId ?? item.id}
              documentId={item.documentId}
              filename={item.filename}
              fields={item.fields}
              holderName={item.holderName}
              holderDiffers={item.holderDiffers}
              acknowledged={item.holderAcknowledged}
              onAcknowledge={() => onAcknowledge(item.id)}
              getCaseId={getCaseId}
              gmailConnected={emailConnection.connected}
              connectHref={connectHref}
              onContractSaved={onContractSaved}
            />
          ) : null}
        </>
      ) : null}
    </GlassCard>
  )
}

/** The documents and debt letter first tasks: the shared upload button, routed through the shared document router. */
function DocumentsTaskCard({ item, onFile, onScan }: { item: TaskItem; onFile: (file: File) => void; onScan: () => void }) {
  const { locale, t } = useLanguage()
  const ui = firstTaskUiCopy[locale]
  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">{ui.taskEyebrow}</p>
      <p className="text-sm font-medium text-[color:var(--text)]">{item.initialMessage}</p>
      <div>
        <p className="text-xs font-semibold text-[color:var(--text-muted)]">{ui.neededLabel}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {item.neededData.map((entry) => (
            <li key={entry} className="rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-2.5 py-1 text-xs text-[color:var(--text)]">
              {entry}
            </li>
          ))}
        </ul>
      </div>
      <UploadEntry
        onFile={onFile}
        onScan={onScan}
        className={pillClassName("accent", "min-h-11 cursor-pointer text-sm disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none")}
      >
        <FileText className="size-4" aria-hidden="true" />
        {t.uploadEntry.label}
      </UploadEntry>
    </GlassCard>
  )
}

/** One uploaded document, its detected kind, and the matching existing handler result. */
function DocumentCard({
  item,
  gmailConnected,
  signerName,
  connectHref,
  getCaseId,
  onContractSaved,
  onReroute,
  onService,
}: {
  item: DocumentItem
  gmailConnected: boolean
  signerName: string | null
  connectHref: string
  getCaseId: () => string | null
  onContractSaved: (fields: EditableContractFields) => void
  onReroute: (id: string, kind: DocumentKind) => void
  onService: (service: ChatService) => void
}) {
  const { locale, t } = useLanguage()
  const copy = t.chat.documentRouter
  const [pickerOpen, setPickerOpen] = useState(false)
  const [holderAcknowledged, setHolderAcknowledged] = useState(false)
  const busy = item.phase === "uploading" || item.phase === "reading"
  const label = t.chat.letter.fileLabel.replace("{name}", item.filename)
  const uploadError = t.letterInbox.errors[(item.uploadCode ?? "") as keyof typeof t.letterInbox.errors] ?? t.letterInbox.errors.generic
  const failureText = item.failure === "upload"
    ? uploadError
    : item.failure === "no_text"
      ? t.letterExplainer.noText
      : item.failure === "too_many_pages"
        ? t.letterExplainer.tooManyPages
        : item.failure === "rate_limited"
          ? t.letterExplainer.rateLimited
          : item.failure === "SCHUFA_OCR_REQUIRED"
            ? copy.schufaOcrRequired
            : copy.error

  return (
    <div className="flex flex-col gap-2">
      {item.pasted ? null : <p className="max-w-[85%] self-end rounded-3xl bg-[var(--chip-hover)] px-4 py-3 text-sm break-all text-[color:var(--text)]">{label}</p>}
      {busy ? (
        <p role="status" className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text-muted)]")}>
          {item.phase === "uploading" ? t.chat.letter.uploading : copy.reading}
        </p>
      ) : null}
      {item.phase === "failed" ? (
        <p role="alert" className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text)]")}>
          {failureText}
        </p>
      ) : null}
      {item.phase === "ready" && item.documentKind && item.result ? (
        <>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <Badge>{copy.kinds[item.documentKind]}</Badge>
            <PillButton variant="glass" onClick={() => setPickerOpen((value) => !value)}>{copy.notThis}</PillButton>
          </div>
          {pickerOpen ? (
            <div className="flex flex-wrap items-center gap-2 self-start">
              <span className="text-xs text-[color:var(--text-muted)]">{copy.pickKind}</span>
              {DOCUMENT_KINDS.map((kind) => (
                <PillButton
                  key={kind}
                  variant={kind === item.documentKind ? "accent" : "glass"}
                  onClick={() => {
                    setPickerOpen(false)
                    onReroute(item.id, kind)
                  }}
                >
                  {copy.kinds[kind]}
                </PillButton>
              ))}
            </div>
          ) : null}
          {item.result.type === "letter" && item.documentId ? (
            <LetterAnswer
              result={item.result.explanation}
              documentId={item.documentId}
              gmailConnected={gmailConnected}
              signerName={signerName}
              suggestedRecipient={item.recipient ?? item.result.suggestedRecipient}
              caseId={getCaseId()}
              debtLetter={item.documentKind === "inkasso"}
            />
          ) : item.result.type === "fill" ? (
            <FillOfferCard offer={item.result.fill} locale={locale} />
          ) : item.result.type === "form" ? (
            <FormOfferCard form={item.result.form} fields={item.result.fields} locale={locale} onOpen={onService} />
          ) : item.result.type === "contract" ? (
            <>
            <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
              <ContractWorkflowCard
                key={item.documentId ?? item.id}
                documentId={item.documentId}
                filename={item.filename}
                fields={item.result.fields}
                holderName={item.result.holderName}
                holderDiffers={item.result.holderDiffers}
                acknowledged={holderAcknowledged}
                onAcknowledge={() => setHolderAcknowledged(true)}
                getCaseId={getCaseId}
                gmailConnected={gmailConnected}
                connectHref={connectHref}
                onContractSaved={onContractSaved}
              />
            </GlassCard>
            {item.result.fill ? <FillOfferCard offer={item.result.fill} locale={locale} /> : null}
            </>
          ) : item.result.type === "schufa" ? (
            <SchufaPlanCard plan={item.result.plan} />
          ) : null}
        </>
      ) : null}
    </div>
  )
}

function SchufaPlanCard({ plan }: { plan: SchufaPlan }) {
  const { locale, t } = useLanguage()
  const copy = t.chat.documentRouter
  const counts = plan.entries.reduce<Partial<Record<SchufaCategory, number>>>((acc, entry) => {
    acc[entry.category] = (acc[entry.category] ?? 0) + 1
    return acc
  }, {})
  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.schufaPlanTitle}</h3>
      {plan.empty ? (
        <p className="text-sm text-[color:var(--text-muted)]">{copy.schufaPlanEmpty}</p>
      ) : (
        <>
          <div>
            <p className="text-xs font-semibold text-[color:var(--text-muted)]">{copy.schufaFound}</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {(Object.keys(counts) as SchufaCategory[]).map((category) => (
                <li key={category} className="rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-2.5 py-1 text-xs text-[color:var(--text)]">
                  {SCHUFA_CATEGORY_LABEL[category][locale]} · {counts[category]}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-[color:var(--text-muted)]">{copy.schufaActions}</p>
            <ol className="mt-1 space-y-2">
              {plan.actions.map((action, index) => (
                <li key={action.id} className="rounded-2xl border border-[color:var(--glass-border)] bg-[var(--chip)] p-3">
                  <p className="text-sm font-semibold text-[color:var(--text)]">{index + 1}. {action.title[locale]}</p>
                  <p className="mt-1 text-sm text-[color:var(--text)]">{action.detail[locale]}</p>
                  {action.horizon ? (
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">{copy.schufaHorizon}: {action.horizon[locale]}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
      {plan.notes.length ? (
        <div>
          <p className="text-xs font-semibold text-[color:var(--text-muted)]">{copy.schufaNotes}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[color:var(--text)]">
            {plan.notes.map((note, index) => <li key={index}>{note[locale]}</li>)}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-[color:var(--text-muted)]">{plan.disclaimer}</p>
    </GlassCard>
  )
}

type EmailCallbackNotice = { kind: "success" } | { kind: "error"; error: string | null }

type OpenOffer = { caseId: string; report: PhoneReportView }

/** The newest report in the thread that still waits for a choice. */
function latestOffer(items: ChatItem[]): OpenOffer | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]
    if (item.kind === "phone" && item.card.step === "done" && item.card.report.offers.length) return { caseId: item.card.caseId, report: item.card.report }
  }
  return null
}

function emailCallbackNotice(callback: ChatEmailCallback | null | undefined): EmailCallbackNotice | null {
  if (!callback) return null
  if (callback.error) return { kind: "error", error: callback.error }
  if (callback.status === "google_connected" || callback.status === "connected") return { kind: "success" }
  return null
}

/** The email onboarding first task: connect Gmail in place, then return to this conversation. */
function EmailConnectTask({
  item,
  connection,
  connectHref,
}: {
  item: TaskItem
  connection: ChatEmailConnection
  connectHref: string
}) {
  const { locale, t } = useLanguage()
  const router = useRouter()
  const ui = firstTaskUiCopy[locale]
  const copy = t.chat
  const link = emailConnectionCopy[locale]
  const [connected, setConnected] = useState(connection.connected && Boolean(connection.email))
  const [email, setEmail] = useState<string | null>(connection.email)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")

  useEffect(() => {
    setConnected(connection.connected && Boolean(connection.email))
    setEmail(connection.email)
  }, [connection.connected, connection.email])

  async function disconnect() {
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch("/api/integrations/google/disconnect", { method: "DELETE" })
      if (!response.ok) throw new Error("disconnect_failed")
      setConnected(false)
      setEmail(null)
      setConfirmDisconnect(false)
      setNotice(link.disconnected)
      router.refresh()
    } catch {
      setNotice(copy.emailConnect.disconnectFailed)
    } finally {
      setBusy(false)
    }
  }

  const unavailable = !connection.available || connection.unavailableReason === "oauth_not_configured"

  return (
    <div className="flex max-w-[95%] flex-col gap-3 self-start">
      <GlassCard hover={false} className="space-y-3 rounded-bl-md p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">{ui.taskEyebrow}</p>
        <p className="text-sm font-medium text-[color:var(--text)]">{item.initialMessage}</p>
        <div>
          <p className="text-xs font-semibold text-[color:var(--text-muted)]">{ui.neededLabel}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {item.neededData.map((entry) => (
              <li key={entry} className="rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-2.5 py-1 text-xs text-[color:var(--text)]">
                {entry}
              </li>
            ))}
          </ul>
        </div>
        {connected && email ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive">{link.connectedAs}</Badge>
              <span className="break-all text-sm font-medium text-[color:var(--text)]">{email}</span>
            </div>
            <p className="text-xs text-[color:var(--text-muted)]">{link.connectedNote}</p>
            {connection.reconnectRequired ? <p role="alert" className="text-sm text-destructive">{link.reconnectRequired}</p> : null}
            <div className="flex flex-wrap gap-2">
              {connection.available ? (
                <a href={connectHref} className={pillClassName("glass")}>{link.reconnect}</a>
              ) : null}
              <PillButton variant="glass" disabled={busy} onClick={() => setConfirmDisconnect((value) => !value)}>
                {copy.emailConnect.disconnect}
              </PillButton>
            </div>
            {confirmDisconnect ? (
              <div role="group" aria-label={link.disconnectQuestion} className="space-y-2 rounded-2xl border border-[color:var(--glass-border)] bg-[var(--chip)] p-3">
                <p className="text-sm text-[color:var(--text-muted)]">{link.disconnectQuestion}</p>
                <div className="flex flex-wrap gap-2">
                  <PillButton variant="accent" disabled={busy} onClick={() => void disconnect()}>{link.confirmDisconnect}</PillButton>
                  <PillButton variant="glass" disabled={busy} onClick={() => setConfirmDisconnect(false)}>{link.cancelDisconnect}</PillButton>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            {connection.reconnectRequired ? <p role="alert" className="text-sm text-destructive">{link.reconnectRequired}</p> : null}
            {connection.unavailableReason === "connection_lookup_failed" ? (
              <p role="status" className="text-sm text-[color:var(--text-muted)]">{link.connectionUnavailable}</p>
            ) : null}
            {unavailable ? (
              <p role="status" className="text-sm text-[color:var(--text-muted)]">{link.notConfiguredNotice}</p>
            ) : (
              <a href={connectHref} className={pillClassName("accent")}>
                {connection.reconnectRequired ? link.reconnect : link.connect}
              </a>
            )}
          </div>
        )}
        {notice ? <p role="status" className="text-sm text-[color:var(--text-muted)]">{notice}</p> : null}
      </GlassCard>
    </div>
  )
}

/** The short result card shown after the Google OAuth callback returns to the chat. */
function EmailCallbackCard({
  notice,
  email,
  connectHref,
}: {
  notice: EmailCallbackNotice
  email: string | null
  connectHref: string
}) {
  const { locale, t } = useLanguage()
  const copy = t.chat
  const link = emailConnectionCopy[locale]

  if (notice.kind === "success") {
    return (
      <GlassCard hover={false} className="max-w-[95%] space-y-2 self-start rounded-bl-md p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="positive">{copy.emailConnect.connectedTitle}</Badge>
        </div>
        {email ? (
          <p className="text-sm text-[color:var(--text)]">
            {link.connectedAs}: <span className="font-semibold break-all">{email}</span>
          </p>
        ) : null}
        <p className="text-sm text-[color:var(--text-muted)]">{copy.emailConnect.successNote}</p>
      </GlassCard>
    )
  }

  const errorMessage = notice.error === "access_denied"
    ? link.authorizationDeclined
    : notice.error === "reconnect_required"
      ? link.reconnectRequired
      : link.connectionFailed

  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="negative">{copy.emailConnect.errorTitle}</Badge>
      </div>
      <p role="alert" className="text-sm text-[color:var(--text)]">{errorMessage}</p>
      <a href={connectHref} className={pillClassName("accent")}>{copy.emailConnect.retry}</a>
    </GlassCard>
  )
}

/** An e-mail the person asked for: what it says, then recipient, subject and German text, sent with one press. */
function EmailCard({ item, gmailConnected, caseId }: { item: EmailItem; gmailConnected: boolean; caseId: string | null }) {
  const { locale, t } = useLanguage()
  const errors = t.outgoingLetter.errors
  if (item.phase === "writing" || !item.letter) {
    return (
      <p role={item.phase === "failed" ? "alert" : "status"} className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text)]")}>
        {item.phase === "failed" ? errors[(item.failure ?? "") as keyof typeof errors] ?? errors.generic : t.chat.emailWriting}
      </p>
    )
  }
  return (
    <GlassCard hover={false} className="w-full max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      {item.letter.check && !item.sent ? <p className="text-sm break-words text-[color:var(--text)]">{mailStamp(item.letter.check, locale)}</p> : null}
      <LetterSendForm
        german={item.letter.german}
        subject={item.letter.subject || defaultSubject("Other")}
        recipient={item.to}
        meaning={locale === "bg" ? item.letter.bulgarian : null}
        recipientNote={item.to ? null : <RecipientFinder text={`${item.letter.subject}\n${item.letter.german}`} />}
        gmailConnected={gmailConnected}
        source={item.sourceId ? { caseId, id: item.sourceId } : null}
        sent={item.sent}
      />
    </GlassCard>
  )
}

/** The email-generator first task: recipient + description, using the existing generator API. */
function EmailGeneratorTask({
  item,
  getCaseId,
  onCaseId,
}: {
  item: TaskItem
  getCaseId: () => string | null
  onCaseId: (caseId: string) => void
}) {
  const { locale, t } = useLanguage()
  const ui = firstTaskUiCopy[locale]
  const copy = t.chat
  const eg = copy.emailGenerator
  const [recipient, setRecipient] = useState<Recipient>("Finanzamt")
  const [description, setDescription] = useState("")
  const [output, setOutput] = useState<null | { loading: true } | LetterResult>(null)
  const [copied, setCopied] = useState(false)

  const loading = output !== null && "loading" in output
  const result = output && !("loading" in output) && !("error" in output) ? output : null
  const errorCode = output && !("loading" in output) && "error" in output ? output.code : undefined
  const errorMessage = errorCode === "AUTHENTICATION_REQUIRED"
    ? copy.errors.AUTHENTICATION_REQUIRED
    : errorCode === "RATE_LIMITED"
      ? copy.errors.RATE_LIMITED
      : eg.error

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = description.trim()
    if (!trimmed || loading) return
    setOutput({ loading: true })
    setCopied(false)
    try {
      const letter = await requestLetter({ description: trimmed, recipient, locale, caseId: getCaseId() })
      setOutput(letter)
      if (!("error" in letter) && letter.caseId) onCaseId(letter.caseId)
    } catch {
      setOutput({ error: true })
    }
  }

  // A letter with an open [gap] is only copied; it must not go straight into a mail.
  const letterReady = Boolean(result?.german && remainingPlaceholders(result.german).length === 0)

  const copyGerman = async () => {
    if (!result?.german) return
    try {
      await navigator.clipboard.writeText(result.german)
      setCopied(true)
    } catch {
      // Clipboard access can be refused; the text stays selectable on screen.
    }
  }

  const downloadGerman = () => {
    if (!result?.german) return
    const blob = new Blob([result.german], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "brief.txt"
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex max-w-[95%] flex-col gap-3 self-start">
      <GlassCard hover={false} className="space-y-3 rounded-bl-md p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">{ui.taskEyebrow}</p>
        <p className="text-sm font-medium text-[color:var(--text)]">{item.initialMessage}</p>
        <div>
          <p className="text-xs font-semibold text-[color:var(--text-muted)]">{ui.neededLabel}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {item.neededData.map((entry) => (
              <li key={entry} className="rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-2.5 py-1 text-xs text-[color:var(--text)]">
                {entry}
              </li>
            ))}
          </ul>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[color:var(--text-muted)]">{eg.recipientLabel}</p>
            <div className="flex flex-wrap gap-2">
              {EMAIL_RECIPIENTS.map((value) => (
                <PillButton
                  key={value}
                  type="button"
                  variant={recipient === value ? "accent" : "glass"}
                  aria-pressed={recipient === value}
                  disabled={loading}
                  onClick={() => setRecipient(value)}
                  className="min-h-10 px-3 text-xs sm:text-sm"
                >
                  {value}
                </PillButton>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--text-muted)]">{eg.descriptionLabel}</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
              rows={4}
              maxLength={4000}
              disabled={loading}
              placeholder={eg.descriptionPlaceholder}
              className="min-h-28 w-full resize-none rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 py-2 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[color:var(--text)] focus-visible:outline-none"
            />
          </label>
          {loading ? (
            <p role="status" className="text-sm text-[color:var(--text-muted)]">{eg.generating}</p>
          ) : null}
          {output && !loading && "error" in output ? (
            <p role="alert" className="text-sm text-destructive">{errorMessage}</p>
          ) : null}
          <PillButton type="submit" variant="accent" disabled={loading || !description.trim()}>{eg.generate}</PillButton>
        </form>
      </GlassCard>
      {result ? (
        <GlassCard hover={false} className="space-y-3 rounded-bl-md p-4">
          <div>
            <h3 className="text-sm font-semibold text-[color:var(--text)]">{eg.germanVersion}</h3>
            <pre lang="de" className="mt-1 max-h-72 overflow-auto rounded-2xl border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 py-2 font-sans text-sm whitespace-pre-wrap text-[color:var(--text)]">{result.german}</pre>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[color:var(--text)]">{eg.bulgarianVersion}</h3>
            <pre lang="bg" className="mt-1 max-h-72 overflow-auto rounded-2xl border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 py-2 font-sans text-sm whitespace-pre-wrap text-[color:var(--text)]">{result.bulgarian}</pre>
          </div>
          {letterReady ? <OwnMailButtons key={result.german} to="" subject={result.subject || defaultSubject(recipient)} body={result.german} /> : null}
          <div className="flex flex-wrap gap-2">
            {letterReady ? null : <PillButton variant="glass" onClick={() => void copyGerman()}>{copied ? eg.copied : eg.copy}</PillButton>}
            <PillButton variant="glass" onClick={downloadGerman}>{eg.downloadTxt}</PillButton>
          </div>
        </GlassCard>
      ) : null}
    </div>
  )
}

/**
 * The question for data a case strictly needs. It appears in the conversation, one
 * field per missing key, and the answer resends the same turn.
 */
function MissingFields({
  item,
  onAnswer,
}: {
  item: MissingItem
  onAnswer: (item: MissingItem, values: Record<string, string>) => void
}) {
  const { t } = useLanguage()
  const copy = t.chat
  const [values, setValues] = useState<Record<string, string>>({})
  const labelFor = (key: string) => (key in copy.fields ? copy.fields[key as keyof typeof copy.fields] : copy.fields.generic)

  if (item.done) {
    return <p className={cn(glassSurface, "max-w-[90%] self-start rounded-[var(--radius)] rounded-bl-md px-4 py-3 text-sm text-[color:var(--text)]")}>{copy.missing.answered}</p>
  }

  const ready = item.keys.length > 0 && item.keys.every((key) => (values[key] ?? "").trim().length > 0)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (ready && !item.busy) onAnswer(item, Object.fromEntries(item.keys.map((key) => [key, (values[key] ?? "").trim()])))
      }}
      className={cn(glassSurface, "max-w-[95%] space-y-3 self-start rounded-[var(--radius)] rounded-bl-md p-4")}
    >
      <p className="text-sm font-semibold text-[color:var(--text)]">{copy.missing.title}</p>
      {item.keys.map((key) => (
        <label key={key} className="block space-y-1">
          <span className="text-xs text-[color:var(--text-muted)]">{labelFor(key)}</span>
          <input
            value={values[key] ?? ""}
            onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
            maxLength={200}
            disabled={item.busy}
            className="min-h-11 w-full rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
          />
        </label>
      ))}
      <PillButton type="submit" variant="accent" icon={ArrowRight} disabled={!ready || item.busy}>{copy.missing.submit}</PillButton>
    </form>
  )
}

/** What the letter means and the first three steps; the full answer is one tap away. */
function LetterAnswer({ result, documentId, gmailConnected, signerName, suggestedRecipient, caseId, sent = false, debtLetter = false }: { result: StoredLetterExplanation; documentId: string; gmailConnected: boolean; signerName: string | null; suggestedRecipient: string | null; caseId: string | null; sent?: boolean; debtLetter?: boolean }) {
  const { locale, t } = useLanguage()
  const copy = t.letterExplainer
  const e = result.explanation
  const days = e.deadline ? daysUntil(e.deadline, new Date()) : null
  const urgency = resolveUrgency(e.urgency, days)
  const steps = chatSteps(e.nextSteps, 6)
  const dateFormat = new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
  const daysText = days === null ? null
    : days < 0 ? copy.deadline.overdue.replace("{days}", String(-days))
      : days === 0 ? copy.deadline.today
        : copy.deadline.daysLeft.replace("{days}", String(days))

  return (
    <GlassCard hover={false} className="max-w-[95%] space-y-3 self-start rounded-bl-md p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={urgencyTone[urgency]}>{copy.urgency[urgency]}</Badge>
        <span className="text-xs tabular-nums text-[color:var(--text-muted)]">
          {e.deadline
            ? `${copy.deadline.label.replace("{date}", dateFormat.format(new Date(`${e.deadline}T00:00:00Z`)))}${daysText ? ` · ${daysText}` : ""}`
            : copy.deadline.none}
        </span>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-[color:var(--text)]">{e.subject || copy.eyebrow}</h2>
        <p className="text-xs text-[color:var(--text-muted)]">{[copy.senderTypes[e.senderType], e.senderName].filter(Boolean).join(" · ")}</p>
      </div>
      <p className="text-sm text-[color:var(--text)]">{e.meaning}</p>
      {e.check ? <p className="text-xs text-[color:var(--text-muted)]">{letterStamp(e.check, locale === "de" ? "de" : "bg")}</p> : null}
      {e.legalBasis ? (
        <p className="text-sm text-[color:var(--text)]">
          <span className="font-semibold">{copy.legalBasis}: </span>
          {e.legalBasis}
        </p>
      ) : null}
      {e.options?.length ? (
        <div>
          <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.options}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[color:var(--text)]">
            {e.options.map((option) => <li key={option}>{option}</li>)}
          </ul>
        </div>
      ) : null}
      {debtLetter || e.senderType === "debt_collector" || e.senderType === "court" ? (
        <PillButton variant="accent" icon={ArrowRight} href={`${localizedPath("/pruefung", locale)}?doc=${documentId}`}>{copy.inkassoCheck}</PillButton>
      ) : null}
      {steps.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.steps}</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-[color:var(--text)]">
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      ) : null}
      {e.replyDraftDe ? (
        <details open className="rounded-2xl border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 py-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-[color:var(--text)]">{copy.reply.heading}</summary>
          <span className="text-xs text-[color:var(--text-muted)]">{copy.reply.hint}</span>
          <div className="pt-2">
            <ReplyDraftSend
              explanation={e}
              signerName={signerName}
              source={{ caseId, id: documentId }}
              sent={sent}
              suggestedRecipient={suggestedRecipient}
              gmailConnected={gmailConnected}
            />
          </div>
        </details>
      ) : null}
      {e.confidence < 0.6 ? <p role="status" className="text-xs text-[color:var(--text-muted)]">{copy.lowConfidence}</p> : null}
      <PillButton variant="glass" icon={ArrowRight} href={`${localizedPath("/dashboard", locale)}?view=brief&doc=${documentId}`}>{t.chat.letter.details}</PillButton>
      <p className="text-xs text-[color:var(--text-muted)]">{copy.disclaimer}</p>
    </GlassCard>
  )
}
