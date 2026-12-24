-- Job seeker profiles: a person who builds a CV can choose to be found by companies.
--
-- One row per user, written ONLY by that user and only after they ticked the consent
-- box in the CV screen (`consent_at` is the proof). The user can read, change and delete
-- the row at any time; deleting the row withdraws the consent. Nothing else reads this
-- table: there is deliberately no company policy yet. A company view will be a later
-- migration with its own review.
--
-- Additive: one new table, no existing row is touched.

create table if not exists public.job_seeker_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  occupation text not null check (char_length(occupation) between 1 and 120),
  place text not null default '' check (char_length(place) <= 120),
  languages jsonb not null default '[]'::jsonb check (jsonb_typeof(languages) = 'array'),
  licence text not null default '' check (char_length(licence) <= 120),
  contact_email text not null default '' check (char_length(contact_email) <= 200),
  contact_phone text not null default '' check (char_length(contact_phone) <= 60),
  consent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.job_seeker_profiles enable row level security;

drop policy if exists job_seeker_profiles_owner_select on public.job_seeker_profiles;
create policy job_seeker_profiles_owner_select
on public.job_seeker_profiles for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists job_seeker_profiles_owner_insert on public.job_seeker_profiles;
create policy job_seeker_profiles_owner_insert
on public.job_seeker_profiles for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists job_seeker_profiles_owner_update on public.job_seeker_profiles;
create policy job_seeker_profiles_owner_update
on public.job_seeker_profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists job_seeker_profiles_owner_delete on public.job_seeker_profiles;
create policy job_seeker_profiles_owner_delete
on public.job_seeker_profiles for delete to authenticated
using ((select auth.uid()) = user_id);

revoke all on public.job_seeker_profiles from anon;
grant select, insert, update, delete on public.job_seeker_profiles to authenticated;
