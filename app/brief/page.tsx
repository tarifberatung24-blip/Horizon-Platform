import { redirect } from "next/navigation"
import { PublicLetterUpload } from "@/components/letters/public-letter-upload"
import { publicLetterEnabled } from "@/lib/letters/public-letter"
import { createClient } from "@/lib/supabase/server"

/**
 * "Качи писмо": the public entry. A visitor uploads or photographs a letter and sees who
 * wrote and the deadline without an account; the full explanation and the reply need one. Lives at `app/brief` (public chrome, no workspace
 * shell) and is reached through the catch-all like `/pricing`.
 *
 * While `publicLetterEnabled()` is false (production until the owner switches it on), and for a
 * signed-in user, the page leads to the dashboard chat, which has the same upload and asks for a
 * login when needed.
 */
export default async function PublicLetterPage() {
  if (!publicLetterEnabled()) redirect("/dashboard")
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect("/dashboard")

  return (
    <main className="min-h-screen bg-background pb-20 pt-24 text-foreground md:pt-28">
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <PublicLetterUpload />
      </div>
    </main>
  )
}
