"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  Bell,
  BookOpen,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Phone,
  PanelLeftOpen,
  Receipt,
  ShieldCheck,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { HorizonWordmark } from "@/components/brand/horizon-wordmark"
import { glassSurface } from "@/components/ui/desk"
import { ShellHistoryContext, ShellHistoryList, type ShellHistory } from "@/components/ui/shell-history"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath, stripLocale } from "@/lib/i18n/routing"
import { isDestinationActive, navGroups, type NavDestinationId } from "@/lib/navigation/horizon-nav"
import { initialsFromName } from "@/lib/ui/initials"
import { cn } from "@/lib/utils"

/**
 * The light workspace shell: a 250px glass sidebar and a glass top header.
 *
 * It is presentational. It reuses the canonical destination list
 * (`lib/navigation/horizon-nav.ts`) and the existing message catalogs, so no
 * route, link target or copy is invented here. Authorization and data loading
 * stay in the server pages that pass `children`.
 *
 * The `.horizon-light` class on the root (and on the portaled mobile sheet)
 * activates the design tokens from `app/globals.css`.
 */
const icons: Record<NavDestinationId, LucideIcon> = {
  controlTower: LayoutDashboard,
  dashboard: LayoutDashboard,
  guide: BookOpen,
  documents: FileText,
  inkasso: CircleCheck,
  schufa: ShieldCheck,
  contracts: WalletCards,
  taxes: Receipt,
  email: MessageCircle,
  vollmacht: ShieldCheck,
  calls: Phone,
  forum: MessageCircle,
  profile: UserRound,
  security: ShieldCheck,
}

const COLLAPSED_KEY = "horizon-sidebar-collapsed"

/**
 * Floating glass rail (a pill of icons that opens into a labelled panel). The
 * colours come from the theme tokens: white glass with black text in the light
 * theme, the navy glass of the dark theme otherwise.
 */
const sidebarSkin = cn(
  "border border-[color:var(--glass-border)] bg-white/85 text-[color:var(--text)] shadow-[var(--shadow)] backdrop-blur-[20px]",
  "dark:bg-[var(--glass)]",
)

export type LightAppShellProps = {
  children: React.ReactNode
  /** First name of the signed-in person, for the greeting and the avatar. */
  firstName?: string | null
  /** Unread messages; the bell shows a count only when it is positive. */
  notificationCount?: number
  /** Part 2 connects the bell to the existing inbox. */
  onNotificationsClick?: () => void
  /** Extra header controls, placed left of the bell (language, privacy, help). */
  headerActions?: React.ReactNode
  /** Replaces the placeholder bell with the real inbox control. */
  notifications?: React.ReactNode
  /** Rendered under the main navigation groups (the admin console link). */
  navExtra?: React.ReactNode
  /** Rendered above the logout button (language switcher, privacy settings). */
  sidebarFooter?: React.ReactNode
  /** Anchor target for the skip link. */
  mainId?: string
}

export function LightAppShell({
  children,
  firstName,
  notificationCount,
  onNotificationsClick,
  headerActions,
  notifications,
  navExtra,
  sidebarFooter,
  mainId = "workspace-content",
}: LightAppShellProps) {
  const { locale, t } = useLanguage()
  const pathname = usePathname() ?? "/"
  const activePath = stripLocale(pathname)
  const view = useSearchParams()?.get("view") ?? null
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [history, setHistory] = useState<ShellHistory | null>(null)
  // The chat fills the screen like a chat app: its history sits in the sidebar, only the messages scroll.
  const isChat = activePath === "/dashboard" && !view

  useEffect(() => {
    try {
      if (window.localStorage.getItem(COLLAPSED_KEY) === "1") setCollapsed(true)
    } catch {
      // Storage can be blocked; the rail then simply starts open.
    }
  }, [])

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0")
      } catch {
        // Not persisted; the choice still applies for this visit.
      }
      return next
    })
  }

  const name = typeof firstName === "string" && firstName.trim() ? firstName.trim() : null
  const initials = initialsFromName(name)
  const greeting = name ? `${t.dashboard.greeting}, ${name}` : t.dashboard.greeting
  const unread = typeof notificationCount === "number" && notificationCount > 0 ? notificationCount : 0

  const renderSidebar = (rail: boolean, inSheet = false) => {
    const iconOnly = rail
    const toggleLabel = iconOnly ? t.appShell.expandNavigation : t.appShell.collapseNavigation
    const ToggleIcon = iconOnly ? ChevronRight : ChevronLeft
    const rowClass = (active: boolean) =>
      cn(
        "flex min-h-11 items-center rounded-full text-sm font-semibold transition-colors duration-200",
        iconOnly ? "size-11 justify-center" : "gap-3 px-3.5",
        active
          ? "border border-transparent bg-[var(--accent)] text-white"
          : "border border-transparent text-[color:var(--text)] hover:bg-[var(--chip-hover)] focus-visible:bg-[var(--chip-hover)]",
      )

    return (
      <div className={cn("flex h-full min-h-0 flex-col", iconOnly ? "items-center gap-3" : "gap-4")}>
        <div className={cn("flex w-full items-center", iconOnly ? "flex-col gap-3" : "justify-between gap-2 px-1")}>
          {iconOnly ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={toggleLabel}
              aria-expanded={false}
              className="grid size-8 place-items-center rounded-full border border-[color:var(--glass-border)] bg-white text-neutral-900 shadow-md transition-transform active:translate-y-px"
            >
              <ToggleIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <Link
            href={localizedPath("/dashboard", locale)}
            className="inline-flex items-center text-[color:var(--text)]"
            aria-label={t.brand.name}
          >
            {iconOnly ? (
              <span className="grid size-11 place-items-center rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] text-base font-bold">
                H
              </span>
            ) : (
              <HorizonWordmark className="text-[1.4rem]" />
            )}
          </Link>
          {!iconOnly && !inSheet ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={toggleLabel}
              aria-expanded
              className="grid size-8 shrink-0 place-items-center rounded-full border border-[color:var(--glass-border)] bg-white text-neutral-900 shadow-md transition-transform active:translate-y-px"
            >
              <ToggleIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {history && !iconOnly ? <ShellHistoryList history={history} onNavigate={() => setMobileOpen(false)} /> : null}

        {(() => {
          const nav = (
        <nav
          aria-label={t.appShell.navigation}
          className={cn("no-scrollbar min-h-0 overflow-y-auto", history && !iconOnly ? "max-h-[40dvh]" : "flex-1", iconOnly ? "w-full" : "")}
        >
          {navGroups.map((group, index) => (
            <div key={group.id} className={cn(iconOnly ? "flex flex-col items-center" : "mb-3")}>
              {iconOnly ? (
                index > 0 ? <span aria-hidden="true" className="my-2 h-px w-7 bg-[var(--glass-border)]" /> : null
              ) : (
                <p className="px-3 pt-2 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-[color:var(--text-muted)] uppercase">
                  {t.navGroups[group.labelKey]}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isDestinationActive(activePath, item.href, view)
                  const Icon = icons[item.id]
                  const label = t.navItems[item.labelKey]
                  return (
                    <li key={item.id}>
                      <Link
                        href={localizedPath(item.href, locale)}
                        aria-current={active ? "page" : undefined}
                        aria-label={iconOnly ? label : undefined}
                        title={iconOnly ? label : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={rowClass(active)}
                      >
                        <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                        {iconOnly ? null : <span className="truncate">{label}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {iconOnly ? null : navExtra}
        </nav>
          )
          // Beside the history the other pages fold into one line, so the conversations keep the room.
          return history && !iconOnly ? (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold text-[color:var(--text)] hover:bg-[var(--chip-hover)]">{t.chat.history.menu}</summary>
              {nav}
            </details>
          ) : nav
        })()}

        <div className={cn("w-full space-y-2 border-t border-[color:var(--glass-border)] pt-3", iconOnly && "flex flex-col items-center")}>
          {iconOnly ? null : sidebarFooter}
          <div className={cn("flex items-center", iconOnly ? "flex-col gap-2" : "gap-3 px-1")}>
            <Link
              href={localizedPath("/profil", locale)}
              aria-label={t.navItems.profile}
              title={iconOnly ? t.navItems.profile : undefined}
              className={cn("flex min-w-0 items-center gap-3", iconOnly ? "" : "flex-1")}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
                {initials || <UserRound className="size-5" aria-hidden="true" />}
              </span>
              {iconOnly ? null : (
                <span className="truncate text-sm font-semibold text-[color:var(--text)]">{name ?? t.navItems.profile}</span>
              )}
            </Link>
            <form action="/auth/logout" method="post">
              <button
                type="submit"
                aria-label={t.nav.logout}
                title={t.nav.logout}
                className="grid size-10 place-items-center rounded-full text-[color:var(--text-muted)] transition-colors duration-200 hover:bg-[var(--chip-hover)] hover:text-[color:var(--text)]"
              >
                <LogOut className="size-[18px]" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  return (
    <ShellHistoryContext.Provider value={setHistory}>
    <div className={cn("horizon-light p-3 sm:p-4", isChat ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh")}>
      <div className={cn("mx-auto flex w-full max-w-[1440px] gap-4", isChat ? "min-h-0 flex-1 items-stretch" : "items-start")}>
        <aside
          aria-label={t.appShell.navigation}
          className={cn(
            sidebarSkin,
            "sticky top-4 hidden shrink-0 flex-col transition-[width] duration-300 motion-reduce:transition-none md:flex",
            collapsed
              ? "max-h-[calc(100dvh-2rem)] w-[76px] self-start rounded-[38px] px-3 py-4"
              : "h-[calc(100dvh-2rem)] w-[260px] rounded-[var(--radius)] p-4",
          )}
        >
          {renderSidebar(collapsed)}
        </aside>

        <div className={cn("flex min-w-0 flex-1 flex-col gap-4", isChat && "min-h-0")}>
          <header
            className={cn(
              glassSurface,
              "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] px-4 py-3 sm:px-5",
              isChat && "border-0 bg-transparent p-0 shadow-none backdrop-blur-none sm:px-0",
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label={t.appShell.openNavigation}
                className="grid size-10 shrink-0 place-items-center rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] text-[color:var(--text)] transition-colors duration-200 hover:bg-[var(--chip-hover)] md:hidden"
              >
                <PanelLeftOpen className="size-5" aria-hidden="true" />
              </button>
              <div className={cn("min-w-0", isChat && "sr-only")}>
                <p className="truncate text-base font-semibold text-[color:var(--text)] sm:text-lg">{greeting}</p>
                {activePath === "/dashboard" ? (
                  <p className="hidden truncate text-xs text-[color:var(--text-muted)] sm:block">{t.chat.welcome}</p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {headerActions}
              {notifications ?? (
                <button
                  type="button"
                  onClick={onNotificationsClick}
                  aria-label={t.appShell.notifications}
                  className="relative grid size-10 place-items-center rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] text-[color:var(--text)] transition-colors duration-200 hover:bg-[var(--chip-hover)]"
                >
                  <Bell className="size-5" aria-hidden="true" />
                  {unread > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  ) : null}
                </button>
              )}

              <Link
                href={localizedPath("/profil", locale)}
                aria-label={t.navItems.profile}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-xs font-bold text-white"
              >
                {initials || <UserRound className="size-5" aria-hidden="true" />}
              </Link>
            </div>
          </header>

          {activePath !== "/dashboard" && activePath !== "/control-tower" ? (
            <Link
              href={localizedPath("/dashboard", locale)}
              className="-mb-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] px-4 text-sm font-semibold text-[color:var(--text)] transition-colors duration-200 hover:bg-[var(--chip-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] md:hidden"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t.appShell.backToChat}
            </Link>
          ) : null}

          <main id={mainId} tabIndex={-1} className={cn("min-w-0 flex-1 focus-visible:outline-none", isChat && "min-h-0")}>
            {children}
          </main>
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className={cn("horizon-light w-[280px] border-0 bg-transparent p-3 shadow-none")}
          aria-describedby={undefined}
        >
          <SheetTitle className="sr-only">{t.brand.name}</SheetTitle>
          <SheetDescription className="sr-only">{t.appShell.navigation}</SheetDescription>
          <div className={cn(sidebarSkin, "h-full rounded-[var(--radius)] p-4")}>{renderSidebar(false, true)}</div>
        </SheetContent>
      </Sheet>
    </div>
    </ShellHistoryContext.Provider>
  )
}
