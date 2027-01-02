-- Rollback for 20270102010000_profiles_birth_date_phone.sql. Drops the stored birth dates and phone numbers.
begin;
alter table public.profiles drop constraint if exists profiles_personal_data_check;
alter table public.profiles
  drop column if exists birth_date,
  drop column if exists phone;
commit;
