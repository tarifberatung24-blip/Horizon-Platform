-- HORIZON Forum: per-language feeds, official news with sources, and draft posts.
--
-- Additive only. Existing posts keep working: they become language 'bg' (the previous
-- default locale), stay 'published', and every existing policy and grant stays in force
-- except the member read policy, which is tightened so drafts are never readable through
-- the Data API. Drafts are read and published only by the server (service role) after the
-- admin allow-list check.

alter table public.forum_posts
  add column if not exists language text not null default 'bg',
  add column if not exists translation_group_id uuid,
  add column if not exists source_name text,
  add column if not exists source_url text;

-- The set of enabled languages lives in code (lib/forum/contract.ts), so adding
-- Romanian, Polish, English or Russian later needs no migration: any ISO-639-1 shape passes.
alter table public.forum_posts drop constraint if exists forum_posts_language_check;
alter table public.forum_posts
  add constraint forum_posts_language_check check (language ~ '^[a-z]{2}$');

alter table public.forum_posts drop constraint if exists forum_posts_status_check;
alter table public.forum_posts
  add constraint forum_posts_status_check check (status in ('published', 'hidden', 'draft'));

alter table public.forum_posts drop constraint if exists forum_posts_official_topic_check;
alter table public.forum_posts
  add constraint forum_posts_official_topic_check
  check (official_topic in ('platform', 'law', 'promotion', 'innovation', 'news'));

-- News from the external editor has no member behind it: official posts may have no author.
alter table public.forum_posts alter column author_id drop not null;
alter table public.forum_posts drop constraint if exists forum_posts_author_present_check;
alter table public.forum_posts
  add constraint forum_posts_author_present_check
  check (author_type = 'official' or author_id is not null);

-- Only official posts carry a source, a translation group or the draft state.
alter table public.forum_posts drop constraint if exists forum_posts_official_only_fields_check;
alter table public.forum_posts
  add constraint forum_posts_official_only_fields_check
  check (
    author_type = 'official'
    or (source_name is null and source_url is null and translation_group_id is null and status <> 'draft')
  );

alter table public.forum_posts drop constraint if exists forum_posts_source_check;
alter table public.forum_posts
  add constraint forum_posts_source_check
  check (
    (source_name is null or char_length(btrim(source_name)) between 1 and 200)
    and (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https?://'))
  );

-- One version per language inside a translation group.
create unique index if not exists forum_posts_translation_language_idx
  on public.forum_posts(translation_group_id, language)
  where translation_group_id is not null;

create index if not exists forum_posts_language_feed_idx
  on public.forum_posts(language, is_pinned desc, created_at desc)
  where status = 'published';

-- Members may read published posts and their own hidden ones, never drafts.
drop policy if exists forum_posts_member_read on public.forum_posts;
create policy forum_posts_member_read
on public.forum_posts for select to authenticated
using (status = 'published' or ((select auth.uid()) = author_id and status = 'hidden'));

grant select (language, translation_group_id, source_name, source_url)
  on public.forum_posts to authenticated;
-- The language of a member post is set by the server from the page locale.
grant insert (language) on public.forum_posts to authenticated;

-- Ideas and improvements live in the existing 'feedback' category. The owner marks an idea
-- 'planned' or 'done' from the admin page; members never write this column.
alter table public.forum_posts add column if not exists idea_status text;
alter table public.forum_posts drop constraint if exists forum_posts_idea_status_check;
alter table public.forum_posts
  add constraint forum_posts_idea_status_check
  check (idea_status is null or (idea_status in ('planned', 'done') and category = 'feedback'));
grant select (idea_status) on public.forum_posts to authenticated;

notify pgrst, 'reload schema';
