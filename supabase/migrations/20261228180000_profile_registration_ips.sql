-- Several profiles from one IP address (owner request, 2026-12-28).
--
-- Holds a keyed hash of the address a profile was registered from, never the address itself.
-- The app writes here only when HORIZON_IP_PROFILE_GUARD and HORIZON_IP_HASH_SECRET are set,
-- so applying this migration alone records nothing. Rows expire after 90 days and disappear
-- with the account. Service role only: no policy, no access for anon or authenticated.
--
-- Additive: one new table and two functions, no existing row is touched.

create table if not exists public.profile_registration_ips (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  registered_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);

alter table public.profile_registration_ips enable row level security;
revoke all on public.profile_registration_ips from public, anon, authenticated;
grant select, insert, delete on public.profile_registration_ips to service_role;

create index if not exists profile_registration_ips_hash_idx
  on public.profile_registration_ips (ip_hash, registered_at);
create index if not exists profile_registration_ips_expires_idx
  on public.profile_registration_ips (expires_at);

-- SECURITY INVOKER on purpose: only the service role may execute these, with its own grants.
create or replace function public.record_profile_ip(p_user_id uuid, p_ip_hash text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.profile_registration_ips where expires_at <= now();
  insert into public.profile_registration_ips (user_id, ip_hash)
  values (p_user_id, p_ip_hash)
  on conflict (user_id) do nothing;
$$;

-- 1 for the first profile of an address, 4 for the fourth. NULL when nothing is recorded.
create or replace function public.profile_ip_position(p_user_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select (
    select count(*)::integer
    from public.profile_registration_ips other
    where other.ip_hash = mine.ip_hash
      and other.expires_at > now()
      and (other.registered_at, other.user_id) <= (mine.registered_at, mine.user_id)
  )
  from public.profile_registration_ips mine
  where mine.user_id = p_user_id and mine.expires_at > now();
$$;

revoke all on function public.record_profile_ip(uuid, text) from public, anon, authenticated;
revoke all on function public.profile_ip_position(uuid) from public, anon, authenticated;
grant execute on function public.record_profile_ip(uuid, text) to service_role;
grant execute on function public.profile_ip_position(uuid) to service_role;
