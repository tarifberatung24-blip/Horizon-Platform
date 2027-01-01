"use client"

import { useCallback, useEffect, useState } from "react"

import { ForumComposer } from "@/components/forum/forum-composer"
import { ForumFeed } from "@/components/forum/forum-feed"
import { readForumForChat } from "@/lib/forum/chat-actions"
import type { ForumComment, ForumPost } from "@/lib/forum/contract"
import { useLanguage } from "@/lib/i18n/language-context"

const copy = {
  bg: { ask: "Нова тема", read: "Темите", loading: "Зареждане…", failed: "Форумът не се зареди.", retry: "Опитай пак" },
  de: { ask: "Neues Thema", read: "Themen", loading: "Wird geladen…", failed: "Das Forum konnte nicht geladen werden.", retry: "Erneut versuchen" },
} as const

/** The forum inside the chat: read, reply and post, with the forum page's own feed and form. */
export function ForumChat() {
  const { locale } = useLanguage()
  const text = copy[locale]
  const [forum, setForum] = useState<{ posts: ForumPost[]; comments: ForumComment[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [writing, setWriting] = useState(false)

  const load = useCallback(() => {
    setFailed(false)
    readForumForChat(locale).then(setForum, () => setFailed(true))
  }, [locale])
  useEffect(load, [load])

  return (
    <div className="space-y-3">
      <button type="button" aria-expanded={writing} onClick={() => setWriting((value) => !value)} className="inline-flex min-h-11 items-center rounded-full border border-[color:var(--glass-border)] px-4 text-sm font-medium text-[color:var(--text)]">
        {writing ? text.read : text.ask}
      </button>
      {writing ? <ForumComposer locale={locale} onPosted={load} /> : null}
      {failed ? (
        <p role="alert" className="text-sm text-[color:var(--text)]">{text.failed} <button type="button" onClick={load} className="font-semibold underline">{text.retry}</button></p>
      ) : forum ? (
        <div className="max-h-[60dvh] overflow-y-auto"><ForumFeed locale={locale} posts={forum.posts} comments={forum.comments} onChanged={load} /></div>
      ) : (
        <p role="status" className="text-sm text-[color:var(--text-muted)]">{text.loading}</p>
      )}
    </div>
  )
}
