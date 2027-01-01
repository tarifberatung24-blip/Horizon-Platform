"use client"

import Link from "next/link"
import { useActionState } from "react"
import { MessageCircle, Pin, ThumbsUp, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  createForumComment,
  deleteForumComment,
  deleteForumPost,
  reportForumContent,
  toggleForumReaction,
  type ForumActionState,
} from "@/lib/forum/actions"
import { getForumCopy } from "@/lib/forum/copy"
import type { ForumComment, ForumPost } from "@/lib/forum/contract"
import type { Locale } from "@/lib/i18n/dictionaries"

export function ForumFeed({
  locale,
  posts,
  comments,
  onChanged,
}: {
  locale: Locale
  posts: readonly ForumPost[]
  comments: readonly ForumComment[]
  /** For a screen that holds the posts itself (the chat): something was written, read them again. */
  onChanged?: () => void
}) {
  const copy = getForumCopy(locale)
  const commentsByPost = new Map<string, ForumComment[]>()
  for (const comment of comments) {
    const current = commentsByPost.get(comment.postId) ?? []
    current.push(comment)
    commentsByPost.set(comment.postId, current)
  }

  return (
    <section aria-labelledby="forum-feed" className="space-y-4">
      <h2 id="forum-feed" className="text-base font-bold">{copy.feedTitle}</h2>
      {posts.length === 0 ? <p className="paper paper-empty px-4 py-8 text-center text-sm text-muted-foreground">{copy.empty}</p> : null}
      {posts.map((post) => (
        <article key={post.id} id={`post-${post.id}`} className="paper scroll-mt-24 p-4 sm:p-5">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                {post.language !== locale ? <span className="rounded-full border border-border px-2 py-0.5 uppercase tracking-wide text-muted-foreground">{post.language}</span> : null}
                {post.ideaStatus ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">{copy.ideaStatus[post.ideaStatus]}</span> : null}
                <span className={post.authorType === "official" ? "text-primary" : "text-muted-foreground"}>
                  {post.authorType === "official" ? copy.official : copy.member}
                </span>
                {post.isPinned ? <span className="inline-flex items-center gap-1 text-primary"><Pin className="size-3" />{copy.pinned}</span> : null}
              </div>
              <h3 className="mt-1 text-base font-bold">{post.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{formatDate(post.createdAt, locale)}</p>
            </div>
            {post.authorType === "official" && post.officialTopic ? (
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{copy.topic[post.officialTopic]}</span>
            ) : null}
          </header>
          {post.language !== locale ? (
            <p className="mt-3 rounded-sm border border-border px-3 py-2 text-xs text-muted-foreground">
              {copy.otherLanguageNote}{" "}
              {post.otherVersions.map((version) => (
                <Link key={version.id} href={`/${version.language}/forum?post=${version.id}#post-${version.id}`} className="font-medium text-primary hover:underline">
                  {copy.readVersion} {copy.languageName[version.language] ?? version.language}
                </Link>
              ))}
            </p>
          ) : post.otherVersions.length > 0 ? (
            <p className="mt-3 text-xs">
              {post.otherVersions.map((version) => (
                <Link key={version.id} href={`/${version.language}/forum?post=${version.id}#post-${version.id}`} className="mr-3 font-medium text-primary hover:underline">
                  {copy.readVersion} {copy.languageName[version.language] ?? version.language}
                </Link>
              ))}
            </p>
          ) : null}
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-foreground">{post.body}</p>
          {post.sourceUrl ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {copy.source}:{" "}
              <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">{post.sourceName ?? post.sourceUrl}</a>
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <form action={onChanged ? async (data) => { await toggleForumReaction(data); onChanged() } : toggleForumReaction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="postId" value={post.id} />
              <Button type="submit" size="sm" variant={post.reacted ? "secondary" : "ghost"}>
                <ThumbsUp className="size-4" /> {post.category === "feedback" ? (post.reacted ? copy.supported : copy.support) : post.reacted ? copy.reacted : copy.useful} {post.helpfulCount > 0 ? `(${post.helpfulCount})` : ""}
              </Button>
            </form>
            <span className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground"><MessageCircle className="size-4" /> {post.commentCount} {copy.comment}</span>
            {post.isLocked ? <span className="text-xs text-muted-foreground">{copy.locked}</span> : null}
            <ReportForm locale={locale} targetType="post" targetId={post.id} />
            {post.own ? <DeleteForm locale={locale} id={post.id} kind="post" label={copy.deleteMine} onChanged={onChanged} /> : null}
          </div>

          <div className="mt-4 space-y-3 border-l-2 border-border pl-4">
            {(commentsByPost.get(post.id) ?? []).map((comment) => (
              <div key={comment.id} className="text-sm">
                <p className="whitespace-pre-wrap leading-6">{comment.body}</p>
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{copy.member} · {formatDate(comment.createdAt, locale)}</span>
                  <ReportForm locale={locale} targetType="comment" targetId={comment.id} />
                  {comment.own ? <DeleteForm locale={locale} id={comment.id} kind="comment" label={copy.deleteMine} onChanged={onChanged} /> : null}
                </div>
              </div>
            ))}
          </div>

          {!post.isLocked ? (
            <CommentForm locale={locale} postId={post.id} onChanged={onChanged} />
          ) : null}
        </article>
      ))}
    </section>
  )
}

/** Tells the screen that holds the posts to read them again once the action succeeded. */
function reloading(action: typeof createForumComment, onChanged?: () => void): typeof createForumComment {
  if (!onChanged) return action
  return async (previous, data) => {
    const state = await action(previous, data)
    if (state.ok) onChanged()
    return state
  }
}

function DeleteForm({ locale, id, kind, label, onChanged }: { locale: Locale; id: string; kind: "post" | "comment"; label: string; onChanged?: () => void }) {
  const copy = getForumCopy(locale)
  const [state, action, pending] = useActionState(reloading(kind === "post" ? deleteForumPost : deleteForumComment, onChanged), initialForumActionState)
  return (
    <form action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending}><Trash2 className="size-4" /> {label}</Button>
      {state.message && !state.ok ? <p role="alert" className="text-xs text-destructive">{copy.deleteFailed}</p> : null}
    </form>
  )
}

function ReportForm({
  locale,
  targetType,
  targetId,
}: {
  locale: Locale
  targetType: "post" | "comment"
  targetId: string
}) {
  const copy = getForumCopy(locale)
  const [state, action, pending] = useActionState(reportForumContent, initialForumActionState)
  const message = state.message === "REPORTED" ? copy.reportSent : state.message ? copy.actionFailed : null
  return (
    <details className="ml-auto text-xs text-muted-foreground">
      <summary className="cursor-pointer hover:text-foreground">{copy.report}</summary>
      <form action={action} className="mt-2 w-64 rounded-sm border border-border bg-background p-3 shadow-sm">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="targetType" value={targetType} />
        <input type="hidden" name="targetId" value={targetId} />
        <label className="block text-xs font-medium">
          {copy.reportReason}
          <textarea name="reason" required minLength={3} maxLength={500} rows={3} className="mt-1.5 w-full resize-y rounded-sm border border-border bg-background p-2 text-sm" />
        </label>
        <p className="mt-2 text-[11px] leading-4">{copy.reportHint}</p>
        {message ? <p aria-live="polite" className={`mt-2 text-xs ${state.ok ? "text-primary" : "text-destructive"}`}>{message}</p> : null}
        <Button type="submit" size="sm" variant="outline" disabled={pending} className="mt-2">{copy.report}</Button>
      </form>
    </details>
  )
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "bg-BG", { dateStyle: "medium" }).format(new Date(value))
}

const initialForumActionState: ForumActionState = { message: null, ok: false }

function CommentForm({ locale, postId, onChanged }: { locale: Locale; postId: string; onChanged?: () => void }) {
  const copy = getForumCopy(locale)
  const [state, action, pending] = useActionState(reloading(createForumComment, onChanged), initialForumActionState)
  return (
    <form action={action} className="mt-4 flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="postId" value={postId} />
        <label className="sr-only" htmlFor={`comment-${postId}`}>{copy.reply}</label>
        <input id={`comment-${postId}`} name="body" required minLength={1} maxLength={4000} placeholder={copy.reply} className="h-10 min-w-0 flex-1 rounded-sm border border-border bg-background px-3 text-sm" />
        <Button type="submit" variant="outline" disabled={pending}>{copy.send}</Button>
      </div>
      {state.message && !state.ok ? <p role="alert" className="text-sm text-destructive">{copy.commentFailed}</p> : null}
    </form>
  )
}
