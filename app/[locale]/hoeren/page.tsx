import { redirect } from "next/navigation"
import { VoiceGuide } from "@/components/voice/voice-guide"
import { liveVoiceScripts } from "@/lib/voice/guide-scripts"
import { createClient } from "@/lib/supabase/server"
import { isLocale, defaultLocale } from "@/lib/i18n/dictionaries"
import { localizedLoginPath } from "@/lib/supabase/auth-routing"

export const metadata = {
  title: "Чуй какво мога",
  description: "Кратко гласово обяснение на услугите в HORIZON.",
}

export default async function VoiceGuidePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(localizedLoginPath(locale, `/${locale}/hoeren`))

  return <VoiceGuide locale={locale} scripts={liveVoiceScripts()} />
}
