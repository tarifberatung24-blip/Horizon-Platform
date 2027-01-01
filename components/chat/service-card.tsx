"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ArrowRight, Users } from "lucide-react"

import { GlassCard, PillButton } from "@/components/ui/desk"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { CHAT_SERVICES, type ChatService, type ServiceIntent } from "@/lib/chat/service-intent"
import { useLanguage } from "@/lib/i18n/language-context"
import { localizedPath } from "@/lib/i18n/routing"
import type { VoiceScript } from "@/lib/voice/guide-scripts"
import type { Locale } from "@/lib/i18n/dictionaries"

const VollmachtStart = dynamic(() => import("@/components/vollmacht/vollmacht-start").then((module) => module.VollmachtStart), { ssr: false })
const GuidedWizard = dynamic(() => import("@/components/finance/guided-wizard").then((module) => module.GuidedWizard), { ssr: false })
const JobSearchView = dynamic(() => import("@/components/jobs/job-search-view").then((module) => module.JobSearchView), { ssr: false })
const CvBuilderView = dynamic(() => import("@/components/jobs/cv-builder-view").then((module) => module.CvBuilderView), { ssr: false })
const RightsView = dynamic(() => import("@/components/benefits/rights-view").then((module) => module.RightsView), { ssr: false })
const VoiceGuide = dynamic(() => import("@/components/voice/voice-guide").then((module) => module.VoiceGuide), { ssr: false })
const ForumChat = dynamic(() => import("@/components/chat/forum-chat").then((module) => module.ForumChat), { ssr: false })
const StandortPanel = dynamic(() => import("@/components/welcome-desk/standort-panel").then((module) => module.StandortPanel), { ssr: false })
const TeamPanel = dynamic(() => import("@/components/welcome-desk/team-panel").then((module) => module.TeamPanel), { ssr: false })

export type ChatServiceContext = {
  voiceScripts: readonly VoiceScript[]
  welcomeDesk: { access: "staff" | "worker" | "none"; organizations: Array<{ id: string; name: string }> }
}

export const SERVICE_LABELS: Record<ChatService, Record<Locale, string>> = {
  jobs: { bg: "Намери работа", de: "Arbeit finden" },
  cv: { bg: "Автобиография", de: "Lebenslauf" },
  rights: { bg: "Какво ми се полага", de: "Was steht mir zu" },
  kindergeld: { bg: "Kindergeld", de: "Kindergeld" },
  steuer: { bg: "Данъци", de: "Steuern" },
  forum: { bg: "Форум", de: "Forum" },
  voice: { bg: "Чуй какво мога", de: "Hör, was ich kann" },
  "welcome-desk": { bg: "Welcome Desk", de: "Welcome Desk" },
  vollmacht: { bg: "Пълномощно", de: "Vollmacht" },
}

/** Voice guide entries (service-catalog ids) that open as a chat service. */
const VOICE_TO_SERVICE: Record<string, ChatService> = { jobs: "jobs", benefits: "rights", kindergeld: "kindergeld", steuer: "steuer", forum: "forum", "welcome-desk": "welcome-desk" }

const welcomeCopy = {
  bg: { open: "Отвори Welcome Desk", close: "Затвори", worker: "Виж страницата си при работодателя", none: "Welcome Desk е за работодатели. Достъпът се дава след разговор с нас.", contact: "Пиши ни" },
  de: { open: "Welcome Desk öffnen", close: "Schließen", worker: "Deine Seite beim Arbeitgeber ansehen", none: "Welcome Desk ist für Arbeitgeber. Den Zugang gibt es nach einem Gespräch mit uns.", contact: "Schreib uns" },
} as const

const headerButton = "inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"

function WelcomeDesk({ context }: { context: ChatServiceContext["welcomeDesk"] | undefined }) {
  const { locale, t } = useLanguage()
  const text = welcomeCopy[locale]
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<"desk" | "team">("desk")

  if (context?.access !== "staff") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-[color:var(--text)]">{text.none}</p>
        <div className="flex flex-wrap gap-2">
          <PillButton variant="accent" icon={ArrowRight} href={localizedPath("/contact", locale)}>{text.contact}</PillButton>
          {context?.access === "worker" ? <PillButton variant="glass" href={`${localizedPath("/dashboard", locale)}?view=agency`}>{text.worker}</PillButton> : null}
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <PillButton variant="accent" icon={Users} onClick={() => setOpen(true)}>{text.open}</PillButton>
      {/* The employer desk is too wide for a chat bubble: it opens over the conversation and closes back into it. */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="flex h-[92dvh] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-[min(1400px,96vw)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2">
            <DialogTitle className="mr-auto text-sm text-slate-900">Welcome Desk</DialogTitle>
            {context.organizations.length && tab === "desk" ? (
              <button type="button" onClick={() => setTab("team")} className={headerButton}>
                <Users className="size-4" aria-hidden />
                {t.agency.team.manage}
              </button>
            ) : null}
            <DialogClose render={<button type="button" className={headerButton}>{text.close}</button>} />
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === "team" && context.organizations.length ? <TeamPanel organizations={context.organizations} onBack={() => setTab("desk")} /> : <StandortPanel locale={locale} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** One service opened inside the conversation, using the same component as its own page. */
export function ServiceCard({
  service,
  search,
  context,
  onOpen,
  restored = false,
}: {
  service: ChatService
  /** Read back from the history: the chat itself decides where to scroll. */
  restored?: boolean
  search?: ServiceIntent["search"]
  context?: ChatServiceContext
  onOpen: (service: ChatService) => void
}) {
  const { locale } = useLanguage()
  const ref = useRef<HTMLDivElement | null>(null)

  // A service is taller than a message: show its beginning, not its end.
  useEffect(() => {
    if (restored) return
    const timer = window.setTimeout(() => ref.current?.scrollIntoView?.({ block: "start" }), 60)
    return () => window.clearTimeout(timer)
  }, [restored])

  return (
    <div ref={ref} data-service={service} className="w-full scroll-mt-4">
      <GlassCard hover={false} className="space-y-3 p-3 sm:p-4">
        <h2 className="text-sm font-semibold text-[color:var(--text)]">{SERVICE_LABELS[service][locale]}</h2>
        {service === "jobs" ? <JobSearchView embedded initial={search} onOpenCv={() => onOpen("cv")} /> : null}
        {service === "cv" ? <CvBuilderView embedded /> : null}
        {service === "rights" ? <RightsView embedded /> : null}
        {service === "kindergeld" || service === "steuer" ? <GuidedWizard kind={service} embedded /> : null}
        {service === "forum" ? <ForumChat /> : null}
        {service === "voice" && context ? (
          <VoiceGuide
            embedded
            locale={locale}
            scripts={context.voiceScripts}
            onOpen={(id) => {
              const target = VOICE_TO_SERVICE[id]
              if (!target || !CHAT_SERVICES.includes(target)) return false
              onOpen(target)
              return true
            }}
          />
        ) : null}
        {service === "vollmacht" ? <VollmachtStart /> : null}
        {service === "welcome-desk" ? <WelcomeDesk context={context?.welcomeDesk} /> : null}
      </GlassCard>
    </div>
  )
}
