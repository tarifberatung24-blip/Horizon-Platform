-- Rollback for 20270101120000_profiles_address.sql. Drops the stored addresses.
begin;
alter table public.profiles drop constraint if exists profiles_address_length_check;
alter table public.profiles
  drop column if exists street,
  drop column if exists postal_code,
  drop column if exists city;
commit;
