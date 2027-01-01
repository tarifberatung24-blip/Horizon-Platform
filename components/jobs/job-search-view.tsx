"use client"

import { useState } from "react"
import { Briefcase, ExternalLink, FileText, MessageCircle } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { buildJobSearchSources, cleanJobSearchTerm, hasJobSearchTerms, type JobSearchSourceId } from "@/lib/jobs/search-links"
import { hasCyrillic, toGermanJobWord, toGermanPlace } from "@/lib/jobs/de-terms"
import { DeskPageHeader, GlassCard, PillButton, deskRail } from "@/components/ui/desk"
import { cn } from "@/lib/utils"

const inputClass =
  "min-h-11 w-full rounded-lg border border-[color:var(--glass-border)] bg-[var(--chip)] px-3 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"

/**
 * "Find work in Germany": the person writes the job and the place; each source
 * opens its own public search with those words filled in. Nothing is read from
 * or stored for those sites (see lib/jobs/search-links).
 */
export function JobSearchView({ embedded = false, initial, onOpenCv }: { embedded?: boolean; initial?: { what: string; where: string }; onOpenCv?: () => void }) {
  const { locale, t } = useLanguage()
  const copy = t.jobs
  const [what, setWhat] = useState(initial?.what ?? "")
  const [where, setWhere] = useState(initial?.where ?? "")
  const [touched, setTouched] = useState(false)

  const ready = hasJobSearchTerms({ what, where })
  const sources = buildJobSearchSources({ what, where })
  // A Bulgarian word we cannot translate would search the German exchange for nothing: say so.
  const leftover = hasCyrillic(toGermanJobWord(cleanJobSearchTerm(what))) || hasCyrillic(toGermanPlace(cleanJobSearchTerm(where)))
  const labels: Record<JobSearchSourceId, string> = {
    arbeitsagentur: copy.sourceArbeitsagentur,
  }
  const chatHref = `${localizedPath("/dashboard", locale)}?q=${encodeURIComponent(copy.chatPrompt)}`

  return (
    <div className={embedded ? undefined : "px-4 py-6 sm:px-6 lg:px-8"}>
      <div className={cn(deskRail, "space-y-4")}>
        {embedded ? null : <DeskPageHeader surface="glass" eyebrow={t.agency.tabs.jobs} title={copy.title} description={copy.description} />}

        <GlassCard className="space-y-4">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setTouched(true) }}>
            <label className="space-y-1.5 text-sm font-semibold text-[color:var(--text)]">
              <span>{copy.whatLabel}</span>
              <input
                className={inputClass}
                value={what}
                maxLength={80}
                autoComplete="off"
                placeholder={copy.whatPlaceholder}
                onChange={(event) => setWhat(event.target.value)}
              />
            </label>
            <label className="space-y-1.5 text-sm font-semibold text-[color:var(--text)]">
              <span>{copy.whereLabel}</span>
              <input
                className={inputClass}
                value={where}
                maxLength={80}
                autoComplete="off"
                placeholder={copy.wherePlaceholder}
                onChange={(event) => setWhere(event.target.value)}
              />
            </label>
          </form>

          <section aria-labelledby="job-sources" className="space-y-2">
            <h2 id="job-sources" className="text-sm font-semibold text-[color:var(--text)]">{copy.sourcesHeading}</h2>
            <ul className="grid gap-2">
              {sources.map((source) => (
                <li key={source.id}>
                  {ready ? (
                    <PillButton variant="accent" icon={Briefcase} href={source.href} className="h-auto min-h-11 w-full justify-between py-2 text-left [&>span]:whitespace-normal">
                      {labels[source.id]}
                    </PillButton>
                  ) : (
                    <PillButton variant="glass" icon={Briefcase} onClick={() => setTouched(true)} className="h-auto min-h-11 w-full justify-between py-2 text-left [&>span]:whitespace-normal">
                      {labels[source.id]}
                    </PillButton>
                  )}
                </li>
              ))}
            </ul>
            {ready && leftover ? <p role="status" className="text-xs text-[color:var(--text-muted)]">{copy.germanHint}</p> : null}
            {touched && !ready ? <p role="status" className="text-xs text-[color:var(--text-muted)]">{copy.needTerm}</p> : null}
            <p className="flex items-start gap-1.5 text-xs text-[color:var(--text-muted)]">
              <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{copy.leaveNote}</span>
            </p>
          </section>
        </GlassCard>

        {embedded ? null : (
        <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[color:var(--text)]">{copy.chatHeading}</h2>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">{copy.chatText}</p>
          </div>
          <PillButton variant="glass" icon={MessageCircle} href={chatHref} className="shrink-0">{copy.chatCta}</PillButton>
        </GlassCard>
        )}

        <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[color:var(--text)]">{copy.cvHeading}</h2>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">{copy.cvText}</p>
          </div>
          <PillButton
            variant="accent"
            icon={FileText}
            {...(onOpenCv ? { onClick: onOpenCv } : { href: `${localizedPath("/dashboard", locale)}?view=cv` })}
            className="shrink-0"
          >
            {copy.cvCta}
          </PillButton>
        </GlassCard>
      </div>
    </div>
  )
}
