"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { agencyHref, type AgencyAccess } from "@/lib/welcome-desk/workspace-access"

type AgencyKind = AgencyAccess["kind"]

/**
 * "Personal" / "Agency" switch. The Agency tab appears only when the server says
 * the person has a real organization membership (worker or staff). Until then,
 * and on any error, the second tab is "Find work in Germany". Every agency route re-checks the
 * membership on the server, so this is presentation, not the gate.
 */
export function WorkspaceSwitcher({ agencyActive }: { agencyActive: boolean }) {
  const { locale, t } = useLanguage()
  const [agency, setAgency] = useState<AgencyKind>("none")

  useEffect(() => {
    let active = true
    fetch("/api/horizon/workspace-access", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { agency?: unknown } | null) => {
        if (!active) return
        setAgency(body?.agency === "worker" || body?.agency === "staff" ? body.agency : "none")
      })
      .catch(() => { if (active) setAgency("none") })
    return () => { active = false }
  }, [])

  const jobsActive = useSearchParams()?.get("view") === "jobs"
  const target = agencyHref(agency)
  const tab = (isActive: boolean) =>
    `flex h-9 items-center justify-center rounded-full text-xs font-semibold transition-colors duration-200 ${
      isActive ? "bg-[var(--accent)] text-white" : "text-[color:var(--text-muted)] hover:text-[color:var(--text)]"
    }`

  // Without an organization the second tab is "Find work in Germany" for everyone.
  // Presentation only: the view needs no membership and reads no data of the person.
  const secondHref = target ?? "/dashboard?view=jobs"
  const secondLabel = target ? t.agency.tabs.agency : t.agency.tabs.jobs
  const secondActive = target ? agencyActive : jobsActive

  return (
    <div className="mt-2 grid grid-cols-2 gap-1 rounded-full border border-[color:var(--glass-border)] bg-[var(--chip)] p-1 backdrop-blur-[20px]">
      <Link href={localizedPath("/dashboard", locale)} className={tab(!secondActive)}>{t.agency.tabs.personal}</Link>
      <Link href={localizedPath(secondHref, locale)} className={tab(secondActive)}>{secondLabel}</Link>
    </div>
  )
}
