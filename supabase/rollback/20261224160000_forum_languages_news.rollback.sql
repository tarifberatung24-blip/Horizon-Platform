-- Rollback for 20261224160000_forum_languages_news.sql.
-- Keeps every row: news posts fall back to the 'platform' topic, drafts become hidden, and
-- official posts without an author are removed because the old schema requires an author.
delete from public.forum_posts where author_id is null;
update public.forum_posts set official_topic = 'platform' where official_topic = 'news';
update public.forum_posts set status = 'hidden' where status = 'draft';

drop policy if exists forum_posts_member_read on public.forum_posts;
create policy forum_posts_member_read
on public.forum_posts for select to authenticated
using (status = 'published' or (select auth.uid()) = author_id);

drop index if exists public.forum_posts_language_feed_idx;
drop index if exists public.forum_posts_translation_language_idx;

alter table public.forum_posts drop constraint if exists forum_posts_source_check;
alter table public.forum_posts drop constraint if exists forum_posts_official_only_fields_check;
alter table public.forum_posts drop constraint if exists forum_posts_author_present_check;
alter table public.forum_posts drop constraint if exists forum_posts_language_check;
alter table public.forum_posts alter column author_id set not null;

alter table public.forum_posts drop constraint if exists forum_posts_status_check;
alter table public.forum_posts add constraint forum_posts_status_check check (status in ('published', 'hidden'));
alter table public.forum_posts drop constraint if exists forum_posts_official_topic_check;
alter table public.forum_posts add constraint forum_posts_official_topic_check
  check (official_topic in ('platform', 'law', 'promotion', 'innovation'));

alter table public.forum_posts drop constraint if exists forum_posts_idea_status_check;
alter table public.forum_posts
  drop column if exists idea_status,
  drop column if exists language,
  drop column if exists translation_group_id,
  drop column if exists source_name,
  drop column if exists source_url;

notify pgrst, 'reload schema';
