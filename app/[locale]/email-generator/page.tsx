import { OutgoingLetter } from "@/components/letters/outgoing-letter"
import { loadEmailConnection } from "@/lib/horizon/email/connection"

export default async function EmailGeneratorPage() {
  const connection = await loadEmailConnection()
  return <OutgoingLetter gmailConnected={connection.connected} gmailAvailable={connection.available} />
}
