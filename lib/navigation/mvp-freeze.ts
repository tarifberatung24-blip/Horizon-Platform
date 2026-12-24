/**
 * MVP freeze (owner decision, 2026-12-24).
 *
 * Functions outside the MVP are taken off the live site, not deleted: their pages redirect to the
 * chat, and the menus, the service finder, the footer and the sitemap stop listing them. Code,
 * APIs and user data stay untouched, so a function is revived by removing its prefix from
 * `frozenPrefixes` (or everything at once with `HORIZON_MVP_FREEZE=off`).
 *
 * MVP (stays live): letters (explain, reply, send), job search, Welcome Desk, benefits and
 * Kindergeld, tax, the voice guide, the forum, the account and the legal pages.
 *
 * Deliberately NOT frozen: the deadline reminder jobs (`/api/notifications`, `/api/radar`), so
 * reminders people already switched on keep arriving, and `/control-tower`, which is only hidden
 * from the menus so the admin team can still open it by URL.
 */
import { stripLocale } from "@/lib/i18n/routing"
import { parseFlag } from "@/lib/build-mode"

export const FROZEN_LANDING_PATH = "/dashboard"

/** Page prefixes that are frozen. Matching is exact or a path segment below the prefix. */
export const frozenPrefixes: readonly string[] = [
  "/vertraege", // contracts + Radar signals
  "/schufa",
  "/kosten-senken",
  "/vollmacht",
  "/konto/vollmacht",
  "/versicherungen",
  "/angebote",
  "/anfrage",
  "/zayavka",
  "/business",
  "/sentinel",
]

/** The freeze is on unless `HORIZON_MVP_FREEZE` is explicitly off. */
export function isMvpFreezeActive(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return parseFlag(env.HORIZON_MVP_FREEZE) !== false
}

export function isFrozenPath(pathname: string, env?: Readonly<Record<string, string | undefined>>): boolean {
  if (!isMvpFreezeActive(env)) return false
  const path = stripLocale(pathname)
  return frozenPrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

/** Drops frozen destinations from a list of entries that carry a `href` (service finder pages). */
export function withoutFrozen<T extends { href: string }>(entries: readonly T[]): T[] {
  return entries.filter((entry) => !isFrozenPath(entry.href.split("?")[0] ?? entry.href))
}
