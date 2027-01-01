import { NextResponse } from "next/server"
import { CASE_TEMPLATE_KEY } from "@/lib/horizon/vollmacht/case-draft"
import { createClient } from "@/lib/supabase/server"

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })

  const { data, error } = await supabase
    .from("vollmacht_templates")
    .select("id,template_key,provider_category,provider_key,language,version,legal_text,authority_scope,review_status,approved_at,expires_at")
    .eq("language", "de")
    // The case template is filled by the phone consultant, never picked in the wizard.
    .neq("template_key", CASE_TEMPLATE_KEY)
    .order("version", { ascending: false })
  if (error) return NextResponse.json({ code: "VOLLMACHT_TEMPLATE_UNAVAILABLE" }, { status: 503 })
  return NextResponse.json({ templates: data ?? [] })
}
