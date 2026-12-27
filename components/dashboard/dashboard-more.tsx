"use client"

import { isMvpFreezeActive } from "@/lib/navigation/mvp-freeze"
import Link from "next/link"
import { ArrowLeft, ChevronRight } from "lucide-react"

import { AttentionList } from "@/components/one/attention-list"
import { YourValueCard } from "@/components/dashboard/your-value-card"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { navGroups } from "@/lib/navigation/horizon-nav"
import { GlassCard, PillButton, deskRail } from "@/components/ui/desk"
import type { YourValue } from "@/lib/value/your-value"
import type { GrundversorgungMatch } from "@/lib/value/grundversorgung"

/**
 * The "Mehr" page. Everything that is not needed to start or continue a case
 * lives here: the short attention list, the existing workspace destinations,
 * the value summary and the product disclaimer.
 */
export function DashboardMore({
  reminders,
  contracts,
  reviewCount,
  profileCompleteness,
  yourValue,
  grundversorgung,
}: {
  reminders: Array<{ id: string; title: string; due_at: string | null; status: string | null }>
  contracts: Array<{ id: string; title: string; monthly_amount: number | null; cancellation_deadline?: string | null; status?: string | null }>
  reviewCount: number
  profileCompleteness: number | null | undefined
  yourValue?: YourValue | null
  grundversorgung?: GrundversorgungMatch[]
}) {
  const { locale, t } = useLanguage()

  return (
    <div className="min-h-full px-4 py-6 text-[color:var(--text)] sm:px-6 lg:px-8">
      <div className={cn(deskRail, "space-y-4")}>
        <header className="space-y-3">
          <PillButton variant="glass" icon={ArrowLeft} href={localizedPath("/dashboard", locale)} className="w-fit">
            {t.dashboardMore.backToChat}
          </PillButton>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--text)]">{t.dashboardMore.title}</h1>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">{t.dashboardMore.description}</p>
          </div>
        </header>

        <AttentionList
          reminders={reminders ?? []}
          contracts={contracts ?? []}
          reviewCount={reviewCount ?? 0}
          profileCompleteness={profileCompleteness}
          paths={{
            documents: localizedPath("/documents", locale),
            contracts: localizedPath("/vertraege", locale),
            profile: localizedPath("/profil", locale),
          }}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {navGroups.map((group) => (
            <GlassCard key={group.id} hover={false} className="p-0">
              <p className="border-b border-[color:var(--glass-border)] px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
                {t.navGroups[group.labelKey]}
              </p>
              <ul className="divide-y divide-[color:var(--glass-border)]">
                {group.items.filter((item) => item.id !== "dashboard").map((item) => (
                  <li key={item.id}>
                    <Link
                      href={localizedPath(item.href, locale)}
                      className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-[color:var(--text)] transition-colors hover:bg-[var(--chip-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                    >
                      {t.navItems[item.labelKey]}
                      <ChevronRight className="size-4 text-[color:var(--text-muted)]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </GlassCard>
          ))}
        </div>

        {yourValue && !isMvpFreezeActive() ? <YourValueCard value={yourValue} grundversorgung={grundversorgung ?? []} /> : null}

        <p className="px-1 text-xs text-[color:var(--text-muted)]">{t.dashboardMore.disclaimer}</p>
      </div>
    </div>
  )
}
