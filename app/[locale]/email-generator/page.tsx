import { OutgoingLetter } from "@/components/letters/outgoing-letter"
import { loadEmailConnection } from "@/lib/horizon/email/connection"
import { loadProfilePrefill } from "@/lib/scanner/profile-prefill"
import { createClient } from "@/lib/supabase/server"

export default async function EmailGeneratorPage() {
  const supabase = await createClient()
  const [connection, { data: { user } }] = await Promise.all([loadEmailConnection(), supabase.auth.getUser()])
  const profile = user ? await loadProfilePrefill(supabase, user.id, null) : null
  const senderName = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ")
  return <OutgoingLetter gmailConnected={connection.connected} gmailAvailable={connection.available} senderName={senderName} />
}
