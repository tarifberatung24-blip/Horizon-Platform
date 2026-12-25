/**
 * Deep links into the public job search of other sites.
 *
 * Horizon does not read, copy or store listings from these sites: the person
 * opens the site's own search with their words already filled in. The
 * Bundesagentur für Arbeit offers no official API and allows third parties to
 * pass its listings on only by contract (HR-BA-XML); Indeed forbids
 * automated access without its written permission. A link needs neither.
 * Indeed is deliberately not used (owner decision, 2026-12-24).
 */

import { toGermanJobWord, toGermanPlace } from "./de-terms"

const MAX_TERM_LENGTH = 80

export type JobSearchInput = { what: string; where: string }
export type JobSearchSourceId = "arbeitsagentur"
export type JobSearchSource = { id: JobSearchSourceId; href: string }

/** Trim, collapse whitespace, drop control characters and cap the length. */
export function cleanJobSearchTerm(value: unknown): string {
  if (typeof value !== "string") return ""
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_TERM_LENGTH)
}

export function hasJobSearchTerms(input: JobSearchInput): boolean {
  return cleanJobSearchTerm(input.what).length > 0 || cleanJobSearchTerm(input.where).length > 0
}

function withParams(base: string, params: Record<string, string>): string {
  const url = new URL(base)
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value)
  return url.toString()
}

/** The links for one search. Empty fields are left out; the sites then show their own start page. */
export function buildJobSearchSources(input: JobSearchInput): JobSearchSource[] {
  const what = toGermanJobWord(cleanJobSearchTerm(input.what))
  const where = toGermanPlace(cleanJobSearchTerm(input.where))
  return [
    {
      id: "arbeitsagentur",
      href: withParams("https://www.arbeitsagentur.de/jobsuche/suche", { angebotsart: "1", was: what, wo: where }),
    },
  ]
}
