import type { CaseEngineRepository } from "@/lib/horizon/case"
import { chatCaseTitle } from "@/lib/chat/turn"
import type { Locale } from "@/lib/i18n/dictionaries"
import type { CallState, PhoneJob, StartResult } from "./agent-client"
import {
  buildCallContext,
  matchCase,
  normalizePhoneNumber,
  openPhoneCalls,
  PHONE_FINISHED,
  PHONE_REPORT_KEY,
  phoneReportKey,
  phoneReportView,
  PHONE_REQUESTED,
  redactNumber,
  suggestCallee,
  suggestNumbers,
  type CallLanguage,
  type CaseMaterial,
  type PendingCall,
  type PhoneReportView,
} from "./job"
import { berlinTime, phoneReportText } from "./report"

/**
 * The phone consultant and the case spine. No table of its own: a call is a
 * `phone_call_requested` event, its report is a case message, and an appointment is a
 * reminder on the case. Everything goes through the caller's own session (RLS).
 */
export type PhoneAgent = { send(job: PhoneJob): Promise<StartResult>; read(callId: string): Promise<CallState> }

export type PhonePreview = {
  caseId: string | null
  cases: { id: string; title: string }[]
  callee: string
  numbers: string[]
  /** Exactly what the consultant gets to know from the case. */
  context: string
}

async function loadMaterial(repository: CaseEngineRepository, caseId: string): Promise<CaseMaterial | null> {
  const owned = await repository.getMine(caseId)
  if (owned.error || !owned.data) return null
  const [facts, letters, pages, messages] = await Promise.all([
    repository.listFacts(caseId),
    repository.loadLetterMaterial(caseId),
    repository.listDocumentPages(caseId),
    repository.listMessages(caseId),
  ])
  return {
    case: owned.data,
    facts: facts.data ?? [],
    letters: letters.data ?? [],
    pages: (pages.data ?? []).map((page) => page.text),
    messages: messages.data ?? [],
  }
}

/** What the person sees before the one "yes". Works for every case they own. */
export async function previewCall(repository: CaseEngineRepository, input: { task: string; caseId?: string | null }): Promise<PhonePreview> {
  const all = (await repository.listMine(100)).data ?? []
  const cases = all.map(({ id, title }) => ({ id, title }))
  const caseId = input.caseId ?? matchCase(input.task, all)
  const material = caseId ? await loadMaterial(repository, caseId) : null
  if (!caseId || !material) return { caseId: null, cases, callee: "", numbers: [], context: "" }
  return {
    caseId,
    cases: cases.some((item) => item.id === caseId) ? cases : [{ id: caseId, title: (await repository.getMine(caseId)).data?.title ?? "" }, ...cases],
    callee: suggestCallee(material),
    numbers: suggestNumbers(material),
    context: buildCallContext(material),
  }
}

export type StartCallInput = {
  callId: string
  caseId: string | null
  number: string
  callee: string
  task: string
  callLanguage: CallLanguage
  locale: Locale
  client: string
}

export type StartCallResult =
  | { status: "started"; caseId: string }
  | { status: "invalid_number" | "case_not_found" | "not_saved" | "number_not_allowed" | "rejected" }

/** The person said yes: record it, then hand the job over. Nothing rings without the record. */
export async function startCall(repository: CaseEngineRepository, agent: PhoneAgent, input: StartCallInput): Promise<StartCallResult> {
  const number = normalizePhoneNumber(input.number)
  if (!number) return { status: "invalid_number" }

  let caseId = input.caseId
  if (!caseId) {
    const created = await repository.createCase({
      title: chatCaseTitle(input.task),
      module: "general",
      intent: "explanation",
      uiLocale: input.locale,
      conversationLocale: input.locale,
      institution: input.callee,
      serviceRequestId: input.callId,
    })
    const reused = created.data ?? (await repository.findCaseByServiceRequestId(input.callId)).data
    if (!reused) return { status: "not_saved" }
    caseId = reused.id
  }
  const material = await loadMaterial(repository, caseId)
  if (!material) return { status: "case_not_found" }

  const recorded = await repository.appendAudit(
    caseId,
    PHONE_REQUESTED,
    { callId: input.callId, callee: input.callee, number: redactNumber(number), callLanguage: input.callLanguage, locale: input.locale },
    { idempotencyKey: `phone-call:${input.callId}` },
  )
  if (recorded.error) return { status: "not_saved" }

  await repository.addMessage(caseId, { role: "user", locale: input.locale, content: input.task, idempotencyKey: `phone-task:${input.callId}` })

  const sent = await agent.send({
    id: input.callId,
    number,
    client: input.client,
    callee: input.callee,
    task: input.task,
    context: buildCallContext(material),
    callLanguage: input.callLanguage,
    reportLanguage: input.locale,
  })
  if (sent === "number_not_allowed" || sent === "rejected") {
    await finish(repository, caseId, input.callId, sent)
    return { status: sent }
  }
  // "unreachable" may still have arrived there: the call stays open and the next look settles it.
  return { status: "started", caseId }
}

/** Closes a call once. Returns true for the one caller that closed it. */
async function finish(repository: CaseEngineRepository, caseId: string, callId: string, outcome: string): Promise<boolean> {
  const mark = crypto.randomUUID()
  const saved = await repository.appendAudit(caseId, PHONE_FINISHED, { callId, outcome, mark }, { idempotencyKey: `phone-finished:${callId}` })
  return saved.data?.metadata.mark === mark
}

const openCalls = async (repository: CaseEngineRepository, caseId: string) => openPhoneCalls((await repository.listAudit(caseId)).data ?? [])

export type CallProgress =
  | { state: "waiting" | "calling" | "unreachable" | "failed" | "unknown" }
  | ({ state: "done"; /** True for the one look that filed the report. */ filedNow: boolean; /** Null when the call brought no appointment, or it was filed before. */ reminderSaved: boolean | null } & PhoneReportView)

/** True when the call is one of this case's and has no result yet. */
export const isOpenCall = async (repository: CaseEngineRepository, caseId: string, callId: string) =>
  (await openCalls(repository, caseId)).some((call) => call.callId === callId)

export type PhoneOverview = { pending: (PendingCall & { caseId: string })[]; reports: (PhoneReportView & { caseId: string; callee: string; createdAt: string })[] }

/** The person's calls across all their cases, newest first. */
export async function listCalls(repository: CaseEngineRepository): Promise<PhoneOverview> {
  const [events, messages] = await Promise.all([
    repository.listMyAudit([PHONE_REQUESTED, PHONE_FINISHED], 200),
    repository.listMyMessagesByKey(PHONE_REPORT_KEY, 30),
  ])
  const calleeOf = new Map((events.data ?? []).filter((event) => event.action === PHONE_REQUESTED).map((event) => [event.metadata.callId, String(event.metadata.callee ?? "")]))
  const caseOf = new Map((events.data ?? []).flatMap((event) => (event.caseId ? [[String(event.metadata.callId), event.caseId] as const] : [])))
  return {
    pending: openPhoneCalls(events.data ?? []).flatMap(({ callId, callee }) => (caseOf.has(callId) ? [{ callId, callee, caseId: caseOf.get(callId)! }] : [])),
    reports: (messages.data ?? []).flatMap((message) => {
      const view = phoneReportView(message)
      return view ? [{ ...view, caseId: message.caseId, callee: calleeOf.get(view.callId) ?? "", createdAt: message.createdAt }] : []
    }),
  }
}

/** Looks how a call is going and, when it is over, files the report and the appointment in the case. */
export async function checkCall(repository: CaseEngineRepository, agent: PhoneAgent, caseId: string, callId: string): Promise<CallProgress> {
  const open = (await openCalls(repository, caseId)).find((call) => call.callId === callId)
  if (!open) {
    const stored = ((await repository.listMessages(caseId)).data ?? []).flatMap((message) => phoneReportView(message) ?? []).find((report) => report.callId === callId)
    return stored ? { state: "done", ...stored, filedNow: false, reminderSaved: null } : { state: "failed" }
  }

  const now = await agent.read(callId)
  if (now.state === "failed" || now.state === "unknown") {
    await finish(repository, caseId, callId, now.state)
    return { state: now.state }
  }
  if (now.state !== "done") return { state: now.state }

  const { report } = now
  const saved = await repository.addMessage(caseId, {
    role: "assistant",
    locale: open.locale,
    content: phoneReportText(report, open.callee, open.locale),
    idempotencyKey: phoneReportKey(callId, report),
  })
  // Not filed: the call stays open and the report is fetched again next time.
  if (saved.error || !saved.data) return { state: "unreachable" }
  const first = await finish(repository, caseId, callId, report.outcome)
  let reminderSaved: boolean | null = null
  if (first && report.appointment) {
    const task = await repository.createTask(caseId, { type: "reminder", dueAt: berlinTime(report.appointment.date, report.appointment.time) })
    reminderSaved = !task.error
  }
  return { state: "done", filedNow: first, callId, text: saved.data.content, recording: report.recording, retold: report.retold, reminderSaved }
}
