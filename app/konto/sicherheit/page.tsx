import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { MfaSettings } from "@/components/auth/mfa-settings"
import { WorkspacePage, WorkspacePageHeader } from "@/components/layout/workspace-page-header"
import { createClient } from "@/lib/supabase/server"
import { requestLocale } from "@/lib/i18n/server-locale"

/**
 * The canonical authenticated Account Security surface, under the Konto/Профил group next to
 * Profil. It is the destination of the `security` navigation entry.
 *
 * The MFA functionality is the existing `MfaSettings` client component; no authentication logic,
 * Supabase behaviour, API or schema is changed. The legacy `/{locale}/protected/security` route
 * redirects here (see `lib/navigation/legacy-redirects.ts`).
 *
 * The public trust page stays at `/{locale}/security` and is a different surface.
 */
export default async function AccountSecurityPage() {
  const locale = await requestLocale()
  const de = locale === "de"
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login?next=/konto/sicherheit")

  return (
    <WorkspacePage>
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="size-4" aria-hidden="true" /> {de ? "Zum Dashboard" : "Към таблото"}</Link>
        <WorkspacePageHeader
          eyebrow={de ? "HORIZON · Konto" : "HORIZON · Профил"}
          title={de ? "Kontosicherheit" : "Сигурност на профила"}
          description={de ? "Verwalte den zusätzlichen Schutz beim Login. Die Einrichtung ist freiwillig und empfohlen." : "Управлявай допълнителната защита при вход. Настройката е доброволна и препоръчителна."}
        />
        <section className="glass-card glass-card-adaptive mt-6 p-5 text-foreground sm:p-6" aria-labelledby="mfa-title">
          <h2 id="mfa-title" className="text-xl font-semibold text-foreground">{de ? "Zwei-Faktor-Authentifizierung (2FA)" : "Двуфакторна автентикация (2FA)"}</h2>
          <MfaSettings />
        </section>
      </div>
    </WorkspacePage>
  )
}
