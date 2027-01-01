"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, Phone, PhoneOff } from "lucide-react"
import { LiveSound } from "@/components/phone/live-sound"
import { CaseVollmachtCard } from "@/components/vollmacht/case-vollmacht-card"
import { GlassCard, PillButton } from "@/components/ui/desk"
import { renderBold } from "@/lib/chat/render-bold"
import { checkPhoneCall, chooseOfferedTime, preparePhoneCall, startPhoneCall, stopPhoneCall } from "@/lib/horizon/phone/actions"
import { CALL_LANGUAGES, type CallLanguage, type PendingCall, type PhoneReportView } from "@/lib/horizon/phone/job"
import type { PhonePreview } from "@/lib/horizon/phone/service"
import { useLanguage } from "@/lib/i18n/language-context"
import { cn } from "@/lib/utils"

/** A new task with what the case knows, a call that is under way, or a finished one. */
export type PhoneCard =
  | { step: "ask"; task: string; preview: PhonePreview }
  | { step: "calling"; caseId: string; call: PendingCall }
  | { step: "done"; caseId: string; report: PhoneReportView }

const POLL_MS = 5000
const field =
  "w-full rounded-2xl border border-[color:var(--field-border)] bg-[var(--field)] px-3 text-sm text-[color:var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"

/** The phone consultant's card, the same in the chat and on the case page. */
export function PhoneCallCard({ start, titled = true, onCaseId, onReport, className }: { start: PhoneCard; /** Off where the page already carries the title. */ titled?: boolean; onCaseId?: (caseId: string) => void; /** The chat keeps the open offers, so the person can also answer in words. */ onReport?: (caseId: string, report: PhoneReportView) => void; className?: string }) {
  const [card, setCard] = useState<PhoneCard>(start)
  return (
    <GlassCard hover={false} className={cn("w-full space-y-3 p-4", className)}>
      {card.step === "ask" ? (
        <Ask
          titled={titled}
          task={card.task}
          preview={card.preview}
          onStarted={(caseId, call) => {
            onCaseId?.(caseId)
            setCard({ step: "calling", caseId, call })
          }}
        />
      ) : null}
      {card.step === "calling" ? <Calling caseId={card.caseId} call={card.call} onDone={(report) => {
        onReport?.(card.caseId, report)
        setCard({ step: "done", caseId: card.caseId, report })
      }} /> : null}
      {card.step === "done" ? <PhoneReport caseId={card.caseId} report={card.report} onReport={onReport} /> : null}
    </GlassCard>
  )
}

function Ask({ titled, task: firstTask, preview: first, onStarted }: { titled: boolean; task: string; preview: PhonePreview; onStarted: (caseId: string, call: PendingCall) => void }) {
  const { locale, t } = useLanguage()
  const copy = t.phoneCall
  const [preview, setPreview] = useState(first)
  const [task, setTask] = useState(firstTask)
  const [callee, setCallee] = useState(first.callee)
  const [number, setNumber] = useState(first.numbers[0] ?? "")
  const [language, setLanguage] = useState<CallLanguage>("de")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // One id per card: pressing twice, or again after a lost answer, never rings twice.
  const callId = useRef<string | null>(null)

  async function changeCase(caseId: string) {
    setBusy(true)
    const next = caseId ? await preparePhoneCall({ task, caseId }).catch(() => null) : { ...preview, caseId: null, callee: "", numbers: [], context: "" }
    if (next) {
      setPreview(next)
      setCallee(next.callee)
      setNumber(next.numbers[0] ?? "")
    }
    setBusy(false)
  }

  async function submit() {
    setBusy(true)
    setProblem(null)
    callId.current ??= crypto.randomUUID()
    try {
      const result = await startPhoneCall({ callId: callId.current, caseId: preview.caseId, number, callee, task, callLanguage: language, locale })
      if (result.status === "started") return onStarted(result.caseId, { callId: callId.current, callee })
      // The refused call is closed in the case; a corrected one is a new call.
      callId.current = null
      setProblem(copy.problems[result.status])
    } catch {
      setProblem(copy.problems.not_saved)
    }
    setBusy(false)
  }

  const ready = callee.trim().length > 1 && number.trim().length > 2 && task.trim().length > 4
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready && !busy) void submit()
      }}
    >
      {titled ? <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.title}</h3> : null}
      <Field label={copy.task}>
        <textarea value={task} onChange={(event) => setTask(event.target.value)} maxLength={600} rows={3} className={cn(field, "py-2")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={copy.callee}>
          <input value={callee} onChange={(event) => setCallee(event.target.value)} maxLength={120} className={cn(field, "min-h-11")} />
        </Field>
        <Field label={copy.number}>
          <input value={number} onChange={(event) => setNumber(event.target.value)} type="tel" inputMode="tel" maxLength={40} className={cn(field, "min-h-11 tabular-nums")} />
        </Field>
      </div>
      <details className="group text-xs text-[color:var(--text-muted)]">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold">{copy.more}<ChevronDown className="size-4 transition-none group-open:rotate-180" aria-hidden="true" /></summary>
        <div className="space-y-3 pb-1">
          {preview.cases.length > 0 ? (
            <Field label={copy.case}>
              <select value={preview.caseId ?? ""} disabled={busy} onChange={(event) => void changeCase(event.target.value)} className={cn(field, "min-h-11")}>
                <option value="">{copy.newCase}</option>
                {preview.cases.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label={copy.language}>
            <select value={language} onChange={(event) => setLanguage(event.target.value as CallLanguage)} className={cn(field, "min-h-11")}>
              {CALL_LANGUAGES.map((code) => <option key={code} value={code}>{copy.languages[code]}</option>)}
            </select>
          </Field>
          {preview.context ? (
            <div className="space-y-1">
              <p>{copy.known}</p>
              <p className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words">{preview.context}</p>
            </div>
          ) : null}
        </div>
      </details>
      {problem ? <p role="alert" className="text-sm text-[color:var(--text)]">{problem}</p> : null}
      <PillButton type="submit" variant="accent" icon={Phone} disabled={!ready || busy} className="w-full sm:w-auto">{copy.yes}</PillButton>
    </form>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-[color:var(--text-muted)]">{label}</span>
      {children}
    </label>
  )
}

function Calling({ caseId, call, onDone }: { caseId: string; call: PendingCall; onDone: (report: PhoneReportView) => void }) {
  const copy = useLanguage().t.phoneCall
  const [state, setState] = useState<"waiting" | "calling" | "unreachable" | "failed" | "unknown">("waiting")
  const [stop, setStop] = useState<"idle" | "sent" | "failed">("idle")
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let active = true
    const look = async () => {
      const now = await checkPhoneCall(caseId, call.callId).catch(() => null)
      if (!active) return
      if (now?.state === "done") return done.current(now)
      setState(now?.state ?? "unreachable")
      if (now?.state !== "failed" && now?.state !== "unknown") timer = setTimeout(look, POLL_MS)
    }
    void look()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [caseId, call.callId])

  async function hangUp() {
    setStop("sent")
    if (!(await stopPhoneCall(caseId, call.callId).catch(() => false))) setStop("failed")
  }

  const running = state === "waiting" || state === "calling"
  return (
    <div className="space-y-3">
      <div role="status" className="space-y-1">
        <p className="text-sm font-semibold text-[color:var(--text)]">{copy.states[state].replace("{callee}", call.callee)}</p>
        {running ? <p className="text-xs text-[color:var(--text-muted)]">{stop === "failed" ? copy.stopFailed : copy.canLeave}</p> : null}
      </div>
      {state === "calling" ? <LiveSound caseId={caseId} callId={call.callId} /> : null}
      {running ? (
        <PillButton variant="glass" icon={PhoneOff} disabled={stop === "sent"} onClick={() => void hangUp()} className="w-full sm:w-auto">
          {stop === "sent" ? copy.stopping : copy.stop}
        </PillButton>
      ) : null}
    </div>
  )
}

/** What came of a call, and the conversation to listen to: first in the person's language, then as it was. */
export function PhoneReport({ caseId, report, onReport }: { caseId: string; report: PhoneReportView; onReport?: (caseId: string, report: PhoneReportView) => void }) {
  const copy = useLanguage().t.phoneCall
  const src = `/api/horizon/cases/${caseId}/calls/${report.callId}/recording`
  return (
    <>
      <p className="text-sm whitespace-pre-wrap text-[color:var(--text)]">{renderBold(report.text)}</p>
      {report.retold ? <Sound label={copy.retold} src={`${src}?sound=retold`} /> : null}
      {report.recording ? <Sound label={copy.recording} src={src} /> : null}
      <CaseVollmachtCard key={report.callId} caseId={caseId} callId={report.callId} />
      {report.offers.length ? <Offers caseId={caseId} report={report} onReport={onReport} /> : null}
    </>
  )
}

/** The times the office offered. One tap is the yes for the second call that confirms one. */
function Offers({ caseId, report, onReport }: { caseId: string; report: PhoneReportView; onReport?: (caseId: string, report: PhoneReportView) => void }) {
  const { locale, t } = useLanguage()
  const copy = t.phoneCall
  const [busy, setBusy] = useState(false)
  const [wish, setWish] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const [next, setNext] = useState<PhoneCard | null>(null)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" })

  async function choose(choice: { date: string; time: string } | { wish: string }) {
    setBusy(true)
    setProblem(null)
    const result = await chooseOfferedTime({ caseId, callId: report.callId, choice, locale }).catch(() => null)
    if (result?.status === "started") return setNext({ step: "calling", caseId: result.caseId, call: result.call })
    setProblem(copy.problems[result?.status ?? "not_saved"])
    setBusy(false)
  }

  if (next?.step === "calling") return <Follow start={next} onReport={onReport} />
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-[color:var(--text)]">{copy.offers}</p>
      <p className="text-xs text-[color:var(--text-muted)]">{copy.confirms}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {report.offers.map(({ date, time, place }) => (
          <PillButton key={`${date}${time}`} variant="glass" disabled={busy} onClick={() => void choose({ date, time })} className="w-full sm:w-auto">
            {[`${weekday.format(new Date(`${date}T00:00:00Z`))}, ${time}`, place].filter(Boolean).join(" · ")}
          </PillButton>
        ))}
      </div>
      <details className="group text-xs text-[color:var(--text-muted)]">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold">{copy.otherTime}<ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" /></summary>
        <form
          className="space-y-2 pb-1"
          onSubmit={(event) => {
            event.preventDefault()
            if (wish.trim().length > 1 && !busy) void choose({ wish })
          }}
        >
          <Field label={copy.wish}>
            <input value={wish} onChange={(event) => setWish(event.target.value)} maxLength={300} className={cn(field, "min-h-11")} />
          </Field>
          <PillButton type="submit" variant="accent" icon={Phone} disabled={wish.trim().length < 2 || busy} className="w-full sm:w-auto">{copy.call}</PillButton>
        </form>
      </details>
      {problem ? <p role="alert" className="text-sm text-[color:var(--text)]">{problem}</p> : null}
    </div>
  )
}

/** The second call, under the choice in the same card. */
function Follow({ start, onReport }: { start: Extract<PhoneCard, { step: "calling" }>; onReport?: (caseId: string, report: PhoneReportView) => void }) {
  const [report, setReport] = useState<PhoneReportView | null>(null)
  if (report) return <PhoneReport caseId={start.caseId} report={report} onReport={onReport} />
  return (
    <Calling
      caseId={start.caseId}
      call={start.call}
      onDone={(done) => {
        onReport?.(start.caseId, done)
        setReport(done)
      }}
    />
  )
}

function Sound({ label, src }: { label: string; src: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-[color:var(--text-muted)]">{label}</p>
      <audio controls preload="none" aria-label={label} className="w-full" src={src} />
    </div>
  )
}
