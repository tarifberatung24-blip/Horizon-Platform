"use server"

import { z } from "zod"
import { createCaseEngine } from "@/lib/horizon/case"
import { createClient } from "@/lib/supabase/server"
import { CASE_TEMPLATE_KEY, prepareCaseVollmacht, type CaseVollmacht } from "./case-draft"
import { saveVollmachtDraft } from "./save-draft"
import { createVollmachtServiceDb } from "./service-db"

const target = z.object({ caseId: z.string().uuid(), callId: z.string().uuid(), locale: z.enum(["bg", "de"]) })

/** For a finished call: the draft the office asked for, or what is missing for it. */
export async function loadCaseVollmacht(input: z.input<typeof target>): Promise<CaseVollmacht> {
  const parsed = target.safeParse(input)
  if (!parsed.success) return { state: "none" }
  const engine = await createCaseEngine()
  if (!engine.repository || !engine.userId) return { state: "none" }
  const { repository, userId } = engine
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const serviceDb = createVollmachtServiceDb()

  return prepareCaseVollmacht(
    {
      repository,
      email: user?.email ?? "",
      async template() {
        const { data } = await supabase
          .from("vollmacht_templates")
          .select("id,template_key,version,legal_text,authority_scope,review_status,approved_at,expires_at")
          .eq("template_key", CASE_TEMPLATE_KEY)
          .eq("review_status", "approved")
          .order("version", { ascending: false })
          .limit(1)
          .maybeSingle()
        return data
      },
      async existing(caseId, templateId) {
        const { data, error } = await supabase
          .from("vollmacht_documents")
          .select("id,status,customer_data,created_at")
          .eq("case_id", caseId)
          .eq("user_id", userId)
          .eq("template_id", templateId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
        // Without this answer a second draft could be written beside a signed one.
        if (error) throw new Error("vollmacht_lookup_failed")
        return data ? { id: data.id, status: data.status, expiryDate: (data.customer_data as { expiryDate?: string }).expiryDate ?? null, createdAt: data.created_at } : null
      },
      async profile() {
        const { data, error } = await supabase.from("profiles").select("first_name,last_name,street,postal_code,city").eq("id", userId).maybeSingle()
        if (error) return null
        return { firstName: data?.first_name ?? "", lastName: data?.last_name ?? "", street: data?.street ?? "", postalCode: data?.postal_code ?? "", city: data?.city ?? "" }
      },
      async save(args) {
        if (!serviceDb) return { ok: false, code: "VOLLMACHT_SAVE_FAILED" }
        return saveVollmachtDraft({ supabase, serviceDb, userId, ...args })
      },
    },
    parsed.data,
  )
}

const profileInput = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  street: z.string().trim().min(3).max(240),
  postalCode: z.string().trim().regex(/^\d{5}$/),
  city: z.string().trim().min(2).max(120),
})

/** The person types the missing name and address once; they stay in the profile. */
export async function saveProfileAddress(input: z.input<typeof profileInput>): Promise<{ ok: boolean }> {
  const parsed = profileInput.safeParse(input)
  if (!parsed.success) return { ok: false }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false }
  const { firstName, lastName, street, postalCode, city } = parsed.data
  const { data, error } = await supabase
    .from("profiles")
    .update({ first_name: firstName, last_name: lastName, street, postal_code: postalCode, city })
    .eq("id", user.id)
    .select("id")
  return { ok: !error && Boolean(data?.length) }
}
