"use server"

import { isLocale } from "@/lib/i18n/dictionaries"
import { createClient } from "@/lib/supabase/server"
import type { ForumComment, ForumPost } from "./contract"
import { loadForum } from "./data"

/** The forum as the chat shows it: the same published posts the forum page reads for this language. */
export async function readForumForChat(locale: string): Promise<{ posts: ForumPost[]; comments: ForumComment[] }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !isLocale(locale)) return { posts: [], comments: [] }
  return loadForum({ language: locale })
}
