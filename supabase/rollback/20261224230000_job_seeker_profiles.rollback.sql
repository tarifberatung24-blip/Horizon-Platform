-- Rollback for 20261224230000_job_seeker_profiles.sql.
-- Drops the table and with it every saved profile (this withdraws all consents).
drop table if exists public.job_seeker_profiles;
