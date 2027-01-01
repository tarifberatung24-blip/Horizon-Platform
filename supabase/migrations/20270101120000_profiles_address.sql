-- Postal address on the profile, needed for a Vollmacht. Prepared only. Not applied to production.
-- Additive: three nullable columns and column grants; profiles stays owner-scoped by its RLS.
begin;

alter table public.profiles
  add column if not exists street text,
  add column if not exists postal_code text,
  add column if not exists city text;

alter table public.profiles drop constraint if exists profiles_address_length_check;
alter table public.profiles
  add constraint profiles_address_length_check
  check (coalesce(char_length(street), 0) <= 240 and coalesce(char_length(postal_code), 0) <= 12 and coalesce(char_length(city), 0) <= 120);

grant update (street, postal_code, city) on public.profiles to authenticated;

commit;
