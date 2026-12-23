"use client"

import Link from "next/link"
import { Mail, MessageCircle } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { isAdminPath, isKintexWorkspacePath, isSelfChromedPath } from "@/lib/kintex-navigation"
import { usePathname } from "next/navigation"
import { HorizonWordmark } from "@/components/brand/horizon-wordmark"
import { cookieNoticeCopy } from "@/components/horizon/cookie-notice-copy"
import { openCookieSettings } from "@/lib/cookies/consent"
import { legalProfile } from "@/lib/legal-profile"

export function GlobalFooter() {
  const { t } = useLanguage()
  const pathname = usePathname() ?? "/"
  // Authenticated workspace routes render the HORIZON shell (see WorkspaceShell).
  // The public Layer 0 footer must not appear inside the operational workspace, nor
  // under a route that owns its full chrome (`/office`, which renders its own header).
  if (isKintexWorkspacePath(pathname) || isSelfChromedPath(pathname) || isAdminPath(pathname)) return null
  const locale = pathname.startsWith("/de") ? "de" : "bg"
  const isDe = locale === "de"

  const groups = [
    {
      title: isDe ? "Plattform" : "Платформа",
      links: [
        { href: "/welcome-desk", label: "Welcome Desk" },
        { href: "/pricing", label: isDe ? "Preise" : "Цени" },
        { href: "/versicherungen", label: isDe ? "Versicherungen" : "Застраховки" },
        { href: "/forum", label: isDe ? "Forum" : "Форум" },
      ],
    },
    {
      title: isDe ? "Hilfe und Schutz" : "Помощ и защита",
      links: [
        { href: "/security", label: isDe ? "Sicherheit" : "Сигурност" },
        { href: "/sicherheit", label: isDe ? "Betrugsschutz" : "Защита от измами" },
        { href: "/contact", label: isDe ? "Kontakt" : "Контакт" },
      ],
    },
    {
      title: isDe ? "Rechtliches" : "Правна информация",
      links: [
        { href: "/impressum", label: t.legal.footer.impressum },
        { href: "/datenschutz", label: t.legal.footer.datenschutz },
        { href: "/agb", label: isDe ? "AGB" : "ОУ" },
        { href: "/widerruf", label: isDe ? "Widerruf" : "Отказ" },
        { href: "/avv", label: t.legal.footer.avv },
        { href: "/subprocessors", label: t.legal.footer.subprocessors },
      ],
    },
  ]

  const linkClass =
    "inline-flex min-h-11 items-center rounded-md text-sm text-foreground/65 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground md:min-h-8"
  const pillClass =
    "glass-surface inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-foreground backdrop-blur-md transition-colors hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"

  return (
    <footer className="glass-chrome relative border-t backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto max-w-[1440px] px-5 pt-12 pb-24 lg:px-8 md:pb-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-5 lg:col-span-5">
            <div className="text-2xl text-foreground">
              <HorizonWordmark />
              <span className="ml-2 text-sm text-foreground/65">by VZG</span>
            </div>
            <p className="max-w-sm text-balance text-sm leading-relaxed text-foreground/65">
              {isDe
                ? "Briefe, Fristen und Verträge einfach erklärt. In deiner Sprache."
                : "Писма, срокове и договори, обяснени ясно. На твоя език."}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href={`mailto:${legalProfile.email}`} className={pillClass}>
                <Mail className="size-4" aria-hidden="true" />
                {legalProfile.email}
              </a>
              <a href={legalProfile.whatsappUrl} target="_blank" rel="noopener noreferrer" className={pillClass}>
                <MessageCircle className="size-4" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>

          <nav
            aria-label={isDe ? "Fußbereich" : "Долна навигация"}
            className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:col-span-7 lg:pl-8"
          >
            {groups.map((group, index) => (
              <div key={group.title} className={index === groups.length - 1 ? "col-span-2 sm:col-span-1" : undefined}>
                <h2 className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-foreground">{group.title}</h2>
                <ul className={index === groups.length - 1 ? "grid grid-cols-2 sm:block" : undefined}>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link href={localizedPath(link.href, locale)} className={linkClass}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-1 border-t border-[color:var(--glass-border)] pt-4 text-xs text-foreground/65 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {"© 2026 "}
            {legalProfile.businessName}
            {", "}
            {legalProfile.city}
          </span>
          <button
            type="button"
            onClick={openCookieSettings}
            className="inline-flex min-h-11 items-center self-start rounded-md transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground md:min-h-8 sm:self-auto"
          >
            {cookieNoticeCopy[locale].settingsLink}
          </button>
        </div>
      </div>
    </footer>
  )
}
