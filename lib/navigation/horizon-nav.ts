/**
 * The single authenticated navigation model for the HORIZON workspace.
 *
 * Every destination here must be an authenticated route: the workspace shell hides the public
 * header/footer and shows account controls, so a public destination would place an anonymous
 * visitor inside the authenticated shell. `lib/navigation/horizon-nav.test.ts` enforces this
 * against `isProtectedAppPath` (the `protectedPrefixes` source of truth).
 *
 * `/security` is the public Layer 0 trust page and must not be listed; the authenticated Account
 * Security surface is `/konto/sicherheit`. `/anspruch` remains public.
 *
 * Desktop sidebar, mobile bottom bar and the mobile "More" sheet all derive from this file, so the
 * three surfaces cannot drift. See docs/HORIZON_NAVIGATION_DESIGN.md.
 */
export type NavDestinationId =
  | "controlTower"
  | "dashboard"
  | "guide"
  | "documents"
  | "inkasso"
  | "schufa"
  | "contracts"
  | "taxes"
  | "email"
  | "vollmacht"
  | "forum"
  | "profile"
  | "security"

export type NavGroupId = "workspace" | "finance" | "account" | "services"

export type NavDestination = {
  id: NavDestinationId
  /** Unlocalized path. Always an authenticated route. */
  href: string
  /** Key into the `navItems` dictionary block. */
  labelKey: NavDestinationId
}

export type NavGroup = {
  id: NavGroupId
  /** Key into the `navGroups` dictionary block. */
  labelKey: NavGroupId
  items: readonly NavDestination[]
}

/**
 * Chat-first consumer dashboard: the chat (`/dashboard`) is the entry point. The guide and the
 * document list stay out (their routes redirect to the chat, see `lib/navigation/chat-first.ts`).
 * The working finance tools (contracts, taxes, SCHUFA, check) and the forum are listed again so
 * they are reachable from every logged-in page without the Control Tower.
 * `/business` is deliberately not listed.
 */
export const navGroups: readonly NavGroup[] = [
  {
    id: "workspace",
    labelKey: "workspace",
    items: [
      { id: "dashboard", href: "/dashboard", labelKey: "dashboard" },
      { id: "controlTower", href: "/control-tower", labelKey: "controlTower" },
    ],
  },
  {
    id: "finance",
    labelKey: "finance",
    items: [
      { id: "contracts", href: "/vertraege", labelKey: "contracts" },
      { id: "taxes", href: "/steuer", labelKey: "taxes" },
      { id: "schufa", href: "/schufa", labelKey: "schufa" },
      { id: "inkasso", href: "/pruefung", labelKey: "inkasso" },
    ],
  },
  {
    id: "account",
    labelKey: "account",
    items: [
      { id: "profile", href: "/profil", labelKey: "profile" },
      { id: "security", href: "/konto/sicherheit", labelKey: "security" },
    ],
  },
  {
    id: "services",
    labelKey: "services",
    items: [
      { id: "email", href: "/konto/integrationen/email", labelKey: "email" },
      { id: "vollmacht", href: "/konto/vollmacht", labelKey: "vollmacht" },
      { id: "forum", href: "/forum", labelKey: "forum" },
    ],
  },
]

/**
 * Mobile bottom bar destinations, in order. Slot 5 is the "More" trigger, which is not a
 * destination and is rendered separately. The chat comes first: it is the consumer entry point.
 */
export const mobilePrimaryIds: readonly NavDestinationId[] = [
  "dashboard",
  "controlTower",
  "vollmacht",
  "profile",
]

export const navDestinations: readonly NavDestination[] = navGroups.flatMap((group) => group.items)

export function findDestination(id: NavDestinationId): NavDestination {
  const found = navDestinations.find((item) => item.id === id)
  if (!found) throw new Error(`Unknown navigation destination: ${id}`)
  return found
}

/**
 * A destination is active when the path is the destination itself or a nested route under it.
 * `/konto/sicherheit` is matched directly; it is not under the `/protected` alias prefix.
 */
export function isDestinationActive(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`)
}
