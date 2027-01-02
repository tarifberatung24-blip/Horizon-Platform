"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { personalDataSchema, type PersonalData, type PersonalDataError } from "./personal"

export async function savePersonalData(input: Partial<PersonalData>): Promise<{ ok: true } | { ok: false; error: PersonalDataError }> {
  const parsed = personalDataSchema.safeParse(input)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    return { ok: false, error: field === "birthDate" || field === "phone" ? field : "name" }
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "save" }

  const { firstName, lastName, birthDate, phone } = parsed.data
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    first_name: firstName,
    last_name: lastName,
    ...(birthDate === undefined ? {} : { birth_date: birthDate || null }),
    ...(phone === undefined ? {} : { phone: phone || null }),
    updated_at: new Date().toISOString(),
  })
  if (error) return { ok: false, error: "save" }
  // The name is shown in the layout and on the dashboard.
  revalidatePath("/", "layout")
  return { ok: true }
}
