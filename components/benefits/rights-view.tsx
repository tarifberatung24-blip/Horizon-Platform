"use client"

import { useState } from "react"
import { ExternalLink, MessageCircle } from "lucide-react"

import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import { evaluateRights, RIGHTS_RULES_AS_OF, type RightsAnswers, type RightsItem, type RightsLocale, type RightsStatus } from "@/lib/benefits/rights"
import { rightsCopy, visibleRightsSteps } from "@/lib/benefits/rights-copy"
import { DeskPageHeader, GlassCard, PillButton, deskRail } from "@/components/ui/desk"
import { cn } from "@/lib/utils"

const STATUS_ORDER: RightsStatus[] = ["may_apply", "wait", "check"]

/** The "rules as of" date comes from the rules, not the clock. */
function formatAsOf() {
  const [y, m, d] = RIGHTS_RULES_AS_OF.split("-")
  return `${d}.${m}.${y}`
}

/**
 * "Какво ми се полага": one short question per screen, then the benefits that may
 * apply, each with the reason, the next step and the official source. The answers
 * stay in this component; nothing is stored or sent anywhere.
 */
export function RightsView({ embedded = false }: { embedded?: boolean }) {
  const { locale } = useLanguage()
  const lang: RightsLocale = locale === "de" ? "de" : "bg"
  const copy = rightsCopy(lang)
  const [answers, setAnswers] = useState<Partial<RightsAnswers>>({})
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(false)

  const steps = visibleRightsSteps(copy.steps, answers)
  const step = steps[Math.min(index, steps.length - 1)]

  function choose(value: string | number | boolean) {
    const next = { ...answers, [step.id]: value } as Partial<RightsAnswers>
    setAnswers(next)
    const remaining = visibleRightsSteps(copy.steps, next)
    if (index + 1 >= remaining.length) setDone(true)
    else setIndex(index + 1)
  }

  function restart() {
    setAnswers({})
    setIndex(0)
    setDone(false)
  }

  const items: RightsItem[] = done
    ? evaluateRights({
        citizenship: "eu",
        arrival: "over_3_months",
        work: "none",
        children: 0,
        babyOrExpecting: false,
        income: "ok",
        housing: "none",
        planningToBuyHome: false,
        business: "none",
        ...answers,
      })
    : []
  const chatHref = `${localizedPath("/dashboard", locale)}?q=${encodeURIComponent(copy.chatPrompt)}`

  return (
    <div className={embedded ? undefined : "px-4 py-6 sm:px-6 lg:px-8"}>
      <div className={cn(deskRail, "space-y-4")}>
        {embedded ? null : <DeskPageHeader surface="glass" eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />}

        {!done ? (
          <GlassCard className="space-y-4">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
              {copy.step.replace("{n}", String(index + 1)).replace("{total}", String(steps.length))}
            </p>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{step.title}</h2>
              {step.hint ? <p className="text-xs text-[color:var(--text-muted)]">{step.hint}</p> : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {step.options.map((option) => (
                <PillButton key={String(option.value)} variant="glass" onClick={() => choose(option.value)} className="h-auto justify-start py-2 text-left [&_span]:whitespace-normal [&_span]:overflow-visible">
                  {option.label}
                </PillButton>
              ))}
            </div>
            {index > 0 ? (
              <div className="print:hidden">
                <PillButton variant="light" onClick={() => setIndex(index - 1)}>{copy.back}</PillButton>
              </div>
            ) : null}
          </GlassCard>
        ) : (
          <div className="space-y-4" data-testid="rights-result">
            <GlassCard className="space-y-2">
              <h2 className="text-lg font-semibold tracking-tight text-[color:var(--text)]">{copy.resultTitle}</h2>
              <p className="text-sm text-[color:var(--text-muted)]">{copy.disclaimer}</p>
              <p className="text-xs text-[color:var(--text-muted)]">{copy.asOf.replace("{date}", formatAsOf())}</p>
            </GlassCard>

            {items.length === 0 ? (
              <GlassCard><p className="text-sm text-[color:var(--text)]">{copy.none}</p></GlassCard>
            ) : (
              STATUS_ORDER.map((status) => {
                const group = items.filter((item) => item.status === status)
                if (group.length === 0) return null
                return (
                  <section key={status} className="space-y-3" aria-label={copy.statusHeadings[status]}>
                    <h3 className="px-1 text-sm font-semibold text-[color:var(--text)]">{copy.statusHeadings[status]}</h3>
                    {group.map((item) => (
                      <GlassCard key={item.id} className="space-y-3" data-testid={`rights-${item.id}`}>
                        <h4 className="text-base font-semibold tracking-tight text-[color:var(--text)]">{item.title[lang]}</h4>
                        <p className="text-sm text-[color:var(--text)]"><span className="font-semibold">{copy.why}: </span>{item.why[lang]}</p>
                        {item.figure ? <p className="text-sm text-[color:var(--text-muted)]">{item.figure[lang]}</p> : null}
                        <p className="text-sm text-[color:var(--text)]"><span className="font-semibold">{copy.next}: </span>{item.next[lang]}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium uppercase tracking-[0.14em] text-[color:var(--text-muted)]">{copy.sources}</span>
                          {item.links.map((link) => (
                            <a
                              key={link.url}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[color:var(--glass-border)] px-3 text-sm font-medium text-[color:var(--text)] hover:bg-[var(--chip-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                            >
                              {link.label[lang]}
                              <ExternalLink className="size-3.5" aria-hidden />
                            </a>
                          ))}
                        </div>
                      </GlassCard>
                    ))}
                  </section>
                )
              })
            )}

            {embedded ? (
              // Already in the chat: the message box below is where to ask.
              <PillButton variant="glass" onClick={restart}>{copy.restart}</PillButton>
            ) : (
            <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[color:var(--text)]">{copy.chatHeading}</h3>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">{copy.chatText}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <PillButton variant="accent" icon={MessageCircle} href={chatHref} className="shrink-0">{copy.chatCta}</PillButton>
                <PillButton variant="glass" onClick={restart}>{copy.restart}</PillButton>
              </div>
            </GlassCard>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
