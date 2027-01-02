-- Birth date and contact phone the person types on the profile page. Prepared only. Not applied to production.
-- Additive: two nullable columns and column grants; profiles stays owner-scoped by its RLS.
begin;

alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists phone text;

alter table public.profiles drop constraint if exists profiles_personal_data_check;
alter table public.profiles
  add constraint profiles_personal_data_check
  check ((birth_date is null or birth_date >= date '1900-01-01') and coalesce(char_length(phone), 0) <= 40);

grant insert (birth_date, phone) on public.profiles to authenticated;
grant update (birth_date, phone) on public.profiles to authenticated;

commit;
