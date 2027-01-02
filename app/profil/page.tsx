import { redirect } from "next/navigation"
import { WorkspacePage } from "@/components/layout/workspace-page-header"
import { createClient } from "@/lib/supabase/server"
import { ProfileForm } from "@/components/finance/profile-form"
import { PersonalDataForm } from "@/components/profile/personal-data-form"
import { JourneyRecordingCard } from "@/components/journey/recording-card"
import { isJourneyRecordingEnabled } from "@/lib/journey/recording"
import { requestLocale } from "@/lib/i18n/server-locale"

export default async function ProfilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")
  const [{ data: profile }, { data: names }, contact, recordingEnabled, locale] = await Promise.all([
    supabase.from("profiles").select("employment_status,household_size,monthly_income,monthly_fixed_costs,completeness").eq("id", user.id).maybeSingle(),
    supabase.from("profiles").select("first_name,last_name").eq("id", user.id).maybeSingle(),
    // Read on its own: before the migration these columns do not exist, and the names must still load.
    supabase.from("profiles").select("birth_date,phone").eq("id", user.id).maybeSingle(),
    isJourneyRecordingEnabled(user.id),
    requestLocale(),
  ])
  return (
    <WorkspacePage>
      <PersonalDataForm
        withContact={!contact.error}
        initial={{
          firstName: names?.first_name ?? "",
          lastName: names?.last_name ?? "",
          birthDate: contact.data?.birth_date ?? "",
          phone: contact.data?.phone ?? "",
        }}
      />
      <ProfileForm userId={user.id} initialProfile={profile} />
      <JourneyRecordingCard initialEnabled={recordingEnabled} locale={locale} />
    </WorkspacePage>
  )
}
