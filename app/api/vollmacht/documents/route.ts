import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { createVollmachtServiceDb } from "@/lib/horizon/vollmacht/service-db"
import { vollmachtDraftSchema } from "@/lib/horizon/vollmacht/schema"
import { renderLockedLegalText, type ApprovedTemplate } from "@/lib/horizon/vollmacht/template"
import { saveVollmachtDraft } from "@/lib/horizon/vollmacht/save-draft"
import { campaignAttributionFromMetadata } from "@/lib/horizon/vollmacht/campaign-attribution"
import { writeVollmachtCampaignEvent } from "@/lib/horizon/vollmacht/campaign-events"
import { withMandatePurpose } from "@/lib/horizon/vollmacht/mvp"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  const rate = checkRateLimit(`vollmacht-create:${user.id}`, { limit: 8, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED", retryAfter: rate.retryAfter }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const parsed = vollmachtDraftSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ code: "INVALID_VOLLMACHT_DATA" }, { status: 400 })

  const serviceDb = createVollmachtServiceDb()
  if (!serviceDb) return NextResponse.json({ code: "VOLLMACHT_STORAGE_UNAVAILABLE" }, { status: 503 })
  const { data: template, error: templateError } = await supabase
    .from("vollmacht_templates")
    .select("id,template_key,provider_category,version,legal_text,authority_scope,review_status,approved_at,expires_at")
    .eq("id", parsed.data.templateId)
    .eq("provider_category", parsed.data.providerCategory)
    .eq("language", "de")
    .eq("review_status", "approved")
    .maybeSingle()
  if (templateError) return NextResponse.json({ code: "VOLLMACHT_TEMPLATE_UNAVAILABLE" }, { status: 503 })
  if (!template) return NextResponse.json({ code: "VOLLMACHT_TEMPLATE_NOT_APPROVED" }, { status: 409 })

  const input = parsed.data
  let providerName = input.providerName
  if (input.providerId) {
    const { data: catalogProvider, error: providerError } = await supabase
      .from("providers")
      .select("id,name,category")
      .eq("id", input.providerId)
      .maybeSingle()
    if (providerError || !catalogProvider) return NextResponse.json({ code: "VOLLMACHT_PROVIDER_NOT_FOUND" }, { status: 400 })
    if (catalogProvider.category.trim().toLocaleLowerCase() !== input.providerCategory) {
      return NextResponse.json({ code: "VOLLMACHT_PROVIDER_CATEGORY_MISMATCH" }, { status: 400 })
    }
    providerName = catalogProvider.name
  }
  let legalText: string
  try {
    legalText = withMandatePurpose(renderLockedLegalText(template as ApprovedTemplate, { ...input, providerName }), input.mandatePurpose ?? "auskunft")
  } catch (error) {
    const code = error instanceof Error && ["template_expired", "scope_not_approved"].includes(error.message) ? error.message : "template_unavailable"
    return NextResponse.json({ code: code === "template_unavailable" ? "VOLLMACHT_TEMPLATE_UNAVAILABLE" : code.toUpperCase() }, { status: 409 })
  }

  const saved = await saveVollmachtDraft({ supabase, serviceDb, userId: user.id, input, template, providerName, legalText })
  if (!saved.ok) return NextResponse.json({ code: saved.code }, { status: saved.code === "INVALID_REPRESENTATIVE" ? 400 : 503 })
  const { id, documentReference, draftSha256 } = saved
  await writeVollmachtCampaignEvent({ userId: user.id, event: "started", locale: input.locale, referenceId: id, attribution: campaignAttributionFromMetadata(user.user_metadata) })
  return NextResponse.json({ id, documentReference, draftSha256, legalText, templateVersion: template.version, status: "draft" }, { status: 201 })
}
