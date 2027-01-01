import { createHash } from "node:crypto"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import type { CaseAuditEvent } from "@/lib/horizon/case/contract"
import { mandateLine, type SentMandate } from "@/lib/horizon/vollmacht/mandate"
import { chatCaseTitle } from "@/lib/chat/turn"
import type { Locale } from "@/lib/i18n/dictionaries"
import type { CallState, PhoneJob, StartResult } from "./agent-client"
import {
  buildCallContext,
  CALL_CAP_MS,
  callCapExceeded,
  callStartedAt,
  CONTEXT_MAX,
  isAhead,
  matchCase,
  normalizePhoneNumber,
  openOffers,
  openPhoneCalls,
  PHONE_FINISHED,
  PHONE_GAVE_UP,
  PHONE_REPORT_KEY,
  phoneReportKey,
  phoneReportView,
  openVollmacht,
  PHONE_REQUESTED,
  redactNumber,
  suggestCallee,
  suggestNumbers,
  type CallLanguage,
  type CaseMaterial,
  type PendingCall,
  type PhoneReportView,
} from "./job"
import { type PhoneReport, berlinTime, phoneReportText, timeText, type OfferedTime } from "./report"

/**
 * The phone consultant and the case spine. No table of its own: a call is a
 * `phone_call_requested` event, its report is a case message, and an appointment is a
 * reminder on the case. Everything goes through the caller's own session (RLS).
 */
export type PhoneAgent = { send(job: PhoneJob): Promise<StartResult>; read(callId: string): Promise<CallState> }
/** The signed and sent Vollmacht of a case, null when there is none that still holds. */
export type MandateLookup = (caseId: string) => Promise<SentMandate | null>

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
  | { status: "invalid_number" | "case_not_found" | "not_saved" | "number_not_allowed" | "rejected" | "line_busy" | "vollmacht_missing" }

/** The person said yes: record it, then hand the job over. Nothing rings without the record. */
export async function startCall(repository: CaseEngineRepository, agent: PhoneAgent, input: StartCallInput, mandate?: MandateLookup): Promise<StartCallResult> {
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

  return ring(repository, agent, caseId, material, { ...input, number }, { number: redactNumber(number) }, mandate)
}

export type ChooseTimeInput = {
  caseId: string
  /** The call that brought the offers. */
  callId: string
  /** One of the offered times, or in the person's words when they can come instead. */
  choice: { date: string; time: string } | { wish: string }
  locale: Locale
  client: string
}
export type ChooseTimeResult = { status: "started"; caseId: string; call: PendingCall } | { status: "answered" | Exclude<StartCallResult["status"], "started"> }

const choiceText = {
  bg: { time: (time: string) => `Избирам ${time}. Обади се пак и потвърди този час.`, wish: (wish: string) => `Тези часове не ми са удобни. Мога: ${wish}. Обади се пак и попитай за друг час.` },
  de: { time: (time: string) => `Ich nehme ${time}. Ruf noch einmal an und bestätige diesen Termin.`, wish: (wish: string) => `Diese Termine passen mir nicht. Ich kann: ${wish}. Ruf noch einmal an und frag nach einem anderen Termin.` },
}

/** The person chose one of the offered times (or none of them): the consultant rings the same office again. */
export async function chooseTime(repository: CaseEngineRepository, agent: PhoneAgent, { caseId, callId, choice, locale, client }: ChooseTimeInput, mandate?: MandateLookup): Promise<ChooseTimeResult> {
  const audit = (await repository.listAudit(caseId)).data ?? []
  const first = audit.find((event) => event.action === PHONE_REQUESTED && event.metadata.callId === callId)
  if (!first) return { status: "case_not_found" }
  const offers = openOffers(audit).get(callId)
  const confirm = "wish" in choice ? undefined : offers?.find((offer) => offer.date === choice.date && offer.time === choice.time)
  if (!offers || (!("wish" in choice) && !confirm)) return { status: "answered" }
  const material = await loadMaterial(repository, caseId)
  if (!material) return { status: "case_not_found" }

  // Two presses, or two open pages, make one call: its id follows from the first one.
  const tries = audit.filter((event) => event.action === PHONE_REQUESTED && event.metadata.follows === callId).length
  const next = nextCallId(callId, tries)
  const callee = String(first.metadata.callee ?? "")
  const task = "wish" in choice ? choiceText[locale].wish(choice.wish) : choiceText[locale].time(timeText(choice))
  const callLanguage = first.metadata.callLanguage as CallLanguage
  const started = await ring(repository, agent, caseId, material, { callId: next, follows: callId, confirm, client, callee, task, callLanguage, locale }, { number: first.metadata.number, follows: callId }, mandate)
  return started.status === "started" ? { ...started, call: { callId: next, callee } } : { status: started.status }
}

function nextCallId(callId: string, tries: number): string {
  const hex = createHash("sha256").update(`${callId}:${tries}`).digest("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

type Ring = Pick<StartCallInput, "callId" | "callee" | "task" | "callLanguage" | "locale" | "client"> & Pick<PhoneJob, "number" | "follows" | "confirm">

/** Records the person's yes, then hands the job over. */
async function ring(repository: CaseEngineRepository, agent: PhoneAgent, caseId: string, material: CaseMaterial, input: Ring, record: Record<string, unknown>, mandate?: MandateLookup): Promise<StartCallResult> {
  const { callId, callee, task, callLanguage, locale, client, number, follows, confirm } = input
  // An office that asked for a Vollmacht is rung again only once a valid one has gone out to it.
  let sent_mandate: SentMandate | null = null
  if (askedForVollmacht((await repository.listAudit(caseId)).data ?? [], callee)) {
    sent_mandate = (await mandate?.(caseId)) ?? null
    if (!sent_mandate) return { status: "vollmacht_missing" }
  }
  const recorded = await repository.appendAudit(caseId, PHONE_REQUESTED, { callId, callee, callLanguage, locale, ...record }, { idempotencyKey: `phone-call:${callId}` })
  if (recorded.error) return { status: "not_saved" }

  await repository.addMessage(caseId, { role: "user", locale, content: task, idempotencyKey: `phone-task:${callId}` })

  const sent = await agent.send({
    id: callId,
    ...(follows ? { follows, confirm } : { number }),
    client,
    callee,
    task,
    context: sent_mandate ? `${mandateLine(sent_mandate)}\n\n${buildCallContext(material)}`.slice(0, CONTEXT_MAX) : buildCallContext(material),
    callLanguage,
    reportLanguage: locale,
  })
  if (sent === "number_not_allowed" || sent === "rejected" || sent === "line_busy") {
    await finish(repository, caseId, callId, sent)
    return { status: sent }
  }
  // "unreachable" may still have arrived there: the call stays open and the next look settles it.
  return { status: "started", caseId }
}

/** Whether an earlier call of this case to this office brought back a wish for a Vollmacht. */
function askedForVollmacht(audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[], callee: string): boolean {
  const name = (value: unknown) => String(value ?? "").trim().toLowerCase()
  const asked = openVollmacht(audit)
  return audit.some((event) => event.action === PHONE_REQUESTED && asked.has(String(event.metadata.callId)) && name(event.metadata.callee) === name(callee))
}

/** Closes a call once. Returns true for the one caller that closed it. */
async function finish(
  repository: CaseEngineRepository,
  caseId: string,
  callId: string,
  outcome: string,
  offers: OfferedTime[] = [],
  vollmacht?: { required: boolean; email: string; reason: string },
  check?: PhoneReport["check"],
): Promise<boolean> {
  const mark = crypto.randomUUID()
  const saved = await repository.appendAudit(
    caseId,
    PHONE_FINISHED,
    { callId, outcome, mark, ...(offers.length ? { offers } : {}), ...(vollmacht?.required ? { vollmacht } : {}), ...(check ? { redhead: { status: check.status, notes: check.notes.map((note) => note.id) } } : {}) },
    { idempotencyKey: `phone-finished:${callId}` },
  )
  return saved.data?.metadata.mark === mark
}

/**
 * The cap: a call that stayed open past it is closed as failed, with the reason in the
 * audit event. The age comes from the trail, so a restart cannot reset it.
 */
async function giveUp(repository: CaseEngineRepository, caseId: string, callId: string, startedAt: string): Promise<boolean> {
  const mark = crypto.randomUUID()
  const saved = await repository.appendAudit(
    caseId,
    PHONE_GAVE_UP,
    { callId, reason: "cap_exceeded", capMs: CALL_CAP_MS, startedAt, mark },
    { idempotencyKey: `phone-gave-up:${callId}` },
  )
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
    repository.listMyAudit([PHONE_REQUESTED, PHONE_FINISHED, PHONE_GAVE_UP], 200),
    repository.listMyMessagesByKey(PHONE_REPORT_KEY, 30),
  ])
  const calleeOf = new Map((events.data ?? []).filter((event) => event.action === PHONE_REQUESTED).map((event) => [event.metadata.callId, String(event.metadata.callee ?? "")]))
  const caseOf = new Map((events.data ?? []).flatMap((event) => (event.caseId ? [[String(event.metadata.callId), event.caseId] as const] : [])))
  const offers = openOffers(events.data ?? [])
  const power = openVollmacht(events.data ?? [])
  return {
    pending: openPhoneCalls(events.data ?? []).flatMap(({ callId, callee }) => (caseOf.has(callId) ? [{ callId, callee, caseId: caseOf.get(callId)! }] : [])),
    reports: (messages.data ?? []).flatMap((message) => {
      const view = phoneReportView(message, offers, power)
      return view ? [{ ...view, caseId: message.caseId, callee: calleeOf.get(view.callId) ?? "", createdAt: message.createdAt }] : []
    }),
  }
}

/** Looks how a call is going and, when it is over, files the report and the appointment in the case. */
export async function checkCall(repository: CaseEngineRepository, agent: PhoneAgent, caseId: string, callId: string): Promise<CallProgress> {
  const audit = (await repository.listAudit(caseId)).data ?? []
  const open = openPhoneCalls(audit).find((call) => call.callId === callId)
  if (!open) {
    const stored = ((await repository.listMessages(caseId)).data ?? []).flatMap((message) => phoneReportView(message, openOffers(audit), openVollmacht(audit)) ?? []).find((report) => report.callId === callId)
    return stored ? { state: "done", ...stored, filedNow: false, reminderSaved: null } : { state: "failed" }
  }

  // The consultant is always asked first: a report that is ready is filed however late we look.
  const now = await agent.read(callId)
  if (now.state === "failed" || now.state === "unknown") {
    await finish(repository, caseId, callId, now.state)
    return { state: now.state }
  }
  if (now.state !== "done") {
    // The cap: the age comes from the audit trail, so a restart cannot reset it.
    const startedAt = callStartedAt(audit, callId)
    if (!startedAt || !callCapExceeded(startedAt)) return { state: now.state }
    await giveUp(repository, caseId, callId, startedAt)
    return { state: "failed" }
  }

  const { report } = now
  const saved = await repository.addMessage(caseId, {
    role: "assistant",
    locale: open.locale,
    content: phoneReportText(report, open.callee, open.locale),
    idempotencyKey: phoneReportKey(callId, report),
  })
  // Not filed: the call stays open and the report is fetched again next time.
  if (saved.error || !saved.data) return { state: "unreachable" }
  const power = { required: report.vollmacht_required, email: report.vollmacht_email, reason: report.vollmacht_reason }
  const first = await finish(repository, caseId, callId, report.outcome, report.offers, power, report.check)
  let reminderSaved: boolean | null = null
  if (first && report.appointment) {
    const task = await repository.createTask(caseId, { type: "reminder", dueAt: berlinTime(report.appointment.date, report.appointment.time) })
    reminderSaved = !task.error
  }
  return {
    state: "done",
    filedNow: first,
    callId,
    text: saved.data.content,
    recording: report.recording,
    retold: report.retold,
    offers: report.offers.filter((offer) => isAhead(offer)),
    vollmachtRequired: power.required,
    vollmachtEmail: power.email,
    vollmachtReason: power.reason,
    reminderSaved,
  }
}
