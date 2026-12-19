/**
 * HORIZON Control Tower — the module cards.
 *
 * One card per HORIZON feature the user can actually open, with live counts
 * taken from data the tower already loaded. Pure: it reads no database, and an
 * unavailable source is reported as `unavailable`, never as a zero.
 */

import type { ControlTowerViewModel, SectionState } from "./view-model"

export const MODULE_IDS = [
  "letters",
  "deadlines",
  "documents",
  "cases",
  "contracts",
  "business",
  "welcomeDesk",
  "account",
] as const
export type ModuleId = (typeof MODULE_IDS)[number]

export const MODULE_COUNT_KEYS = ["open", "dueSoon", "needsReview", "cancelSoon", "awaitingApproval", "inProgress", "total"] as const
export type ModuleCountKey = (typeof MODULE_COUNT_KEYS)[number]

export type ModuleCount = { key: ModuleCountKey; value: number; urgent: boolean }

export type ModulePreview = { id: string; title: string; status: string }

/** Chat questions a card can prefill; the text lives in the copy so it follows the locale. */
export const MODULE_ASKS = ["letters", "deadlines", "cases"] as const
export type ModuleAsk = (typeof MODULE_ASKS)[number]

export type TowerModule = {
  id: ModuleId
  /**
   * Locale-free deep link for the card's single next-step button. Always a page that exists:
   * `/documents` and `/guide` redirect to the chat, so the cards never point there.
   */
  href: string
  /** When set, the button opens the chat with this question prefilled (`?q=`), not sent. */
  ask?: ModuleAsk
  state: SectionState
  /** Non-zero counts only, most urgent first. */
  counts: ModuleCount[]
  previews: ModulePreview[]
  /** True when the module still needs a one-time setup (e.g. no business profile yet). */
  needsSetup: boolean
}

const DAY_MS = 86_400_000
const DONE_CASE_STATUSES = new Set(["completed", "cancelled", "done", "archived"])
const RUNNING = new Set(["pending", "queued", "running", "paused"])

function dayIndex(dateOnly: string | null | undefined): number | null {
  if (!dateOnly) return null
  const time = Date.parse(`${dateOnly.slice(0, 10)}T00:00:00.000Z`)
  return Number.isFinite(time) ? Math.floor(time / DAY_MS) : null
}

/** Due on or before `today + days` (overdue counts as due soon). */
function withinDays(dateOnly: string | null | undefined, today: string, days: number): boolean {
  const due = dayIndex(dateOnly)
  const now = dayIndex(today)
  if (due === null || now === null) return false
  return due - now <= days
}

function counts(list: Array<[ModuleCountKey, number, boolean]>): ModuleCount[] {
  return list
    .filter(([, value]) => value > 0)
    .map(([key, value, urgent]) => ({ key, value, urgent }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent))
}

function stateOf(source: SectionState, hasItems: boolean): SectionState {
  if (source === "unavailable") return "unavailable"
  return hasItems ? "ready" : "empty"
}

/**
 * Builds the module cards. `today` is the Europe/Berlin calendar date
 * (`YYYY-MM-DD`). Welcome Desk is left out unless the user has a membership or
 * cases; business without a profile becomes a small set-up card.
 */
export function buildModules(model: ControlTowerViewModel, today: string): TowerModule[] {
  const deadlines = model.deadlines.items.filter((item) => item.status === "open" || item.status === "due")
  const letterDeadlines = deadlines.filter((item) => item.source === "letter")
  const reminderDeadlines = deadlines.filter((item) => item.source !== "letter" && item.source !== "worker")
  const letterDocuments = model.documents.items.filter((item) => item.kind === "letter")
  const uploads = model.documents.items.filter((item) => item.kind !== "letter")
  const openPersonal = model.personalCases.items.filter((item) => !DONE_CASE_STATUSES.has(item.status))
  const openBusiness = model.businessCases.items.filter((item) => !DONE_CASE_STATUSES.has(item.status))
  const runsInProgress = model.runs.items.filter((item) => RUNNING.has(item.status))

  const modules: TowerModule[] = [
    {
      id: "letters",
      // An explained letter opens its answer; with none yet the chat starts the explanation.
      href: letterDeadlines[0]?.href ?? "/dashboard",
      ask: letterDeadlines[0]?.href ? undefined : "letters",
      state: stateOf(model.deadlines.state, letterDeadlines.length > 0),
      counts: counts([
        ["dueSoon", letterDeadlines.filter((item) => withinDays(item.dueAt, today, 7)).length, true],
        ["open", letterDeadlines.length, false],
      ]),
      previews: letterDeadlines.slice(0, 3).map((item) => ({ id: item.id, title: item.title, status: item.dueAt ?? "" })),
      needsSetup: false,
    },
    {
      id: "deadlines",
      href: "/dashboard",
      ask: "deadlines",
      state: stateOf(model.deadlines.state, reminderDeadlines.length > 0),
      counts: counts([
        ["dueSoon", reminderDeadlines.filter((item) => withinDays(item.dueAt, today, 7)).length, true],
        ["open", reminderDeadlines.length, false],
      ]),
      previews: reminderDeadlines.slice(0, 3).map((item) => ({ id: item.id, title: item.title, status: item.dueAt ?? "" })),
      needsSetup: false,
    },
    {
      id: "documents",
      // The dashboard overview lists the uploads; `/documents` redirects to the chat.
      href: "/dashboard?view=overview",
      state: stateOf(model.documents.state, model.documents.items.length > 0),
      counts: counts([
        ["needsReview", model.documents.items.filter((item) => item.processingStatus === "needs_review").length, true],
        ["total", uploads.length + letterDocuments.length, false],
      ]),
      previews: model.documents.items.slice(0, 3).map((item) => ({ id: item.id, title: item.filename, status: item.processingStatus })),
      needsSetup: false,
    },
    {
      id: "cases",
      // A running case continues in the chat; without one the chat starts it. `/guide` redirects there.
      href: openPersonal[0] ? `/dashboard?case=${encodeURIComponent(openPersonal[0].id)}` : "/dashboard",
      ask: openPersonal[0] ? undefined : "cases",
      state: stateOf(model.personalCases.state, model.personalCases.items.length > 0),
      counts: counts([["open", openPersonal.length, false]]),
      previews: openPersonal.slice(0, 3).map((item) => ({ id: item.id, title: item.title, status: item.status })),
      needsSetup: false,
    },
    {
      id: "contracts",
      href: "/vertraege",
      state: stateOf(model.contracts.state, model.contracts.items.length > 0),
      counts: counts([
        ["cancelSoon", model.contracts.items.filter((item) => withinDays(item.cancellationDeadline, today, 30) && !withinDays(item.cancellationDeadline, today, -1)).length, true],
        ["total", model.contracts.items.length, false],
      ]),
      previews: model.contracts.items.slice(0, 3).map((item) => ({ id: item.id, title: item.title, status: item.cancellationDeadline ?? item.status })),
      needsSetup: false,
    },
    {
      id: "business",
      href: "/business",
      state: model.hasBusinessProfile ? stateOf(model.businessCases.state, openBusiness.length + model.approvals.items.length + runsInProgress.length > 0) : "empty",
      counts: model.hasBusinessProfile
        ? counts([
            ["awaitingApproval", model.approvals.items.length, true],
            ["inProgress", runsInProgress.length, false],
            ["open", openBusiness.length, false],
          ])
        : counts([["awaitingApproval", model.approvals.items.length, true]]),
      previews: model.hasBusinessProfile ? openBusiness.slice(0, 3).map((item) => ({ id: item.id, title: item.title, status: item.status })) : [],
      needsSetup: !model.hasBusinessProfile,
    },
  ]

  if (model.showWelcomeDesk) {
    modules.push({
      id: "welcomeDesk",
      href: "/welcome-desk/standort",
      state: stateOf(model.nextActions.state, model.nextActions.items.length > 0),
      counts: counts([["open", model.nextActions.items.length, model.nextActions.items.some((item) => item.priority === 1)]]),
      previews: [],
      needsSetup: false,
    })
  }

  modules.push({ id: "account", href: "/profil", state: "ready", counts: [], previews: [], needsSetup: false })
  return modules
}
