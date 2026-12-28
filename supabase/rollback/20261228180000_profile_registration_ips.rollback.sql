-- Rollback for 20261228180000_profile_registration_ips.sql.
-- Drops the functions and the table with every stored hash. Unset HORIZON_IP_PROFILE_GUARD first.
drop function if exists public.profile_ip_position(uuid);
drop function if exists public.record_profile_ip(uuid, text);
drop table if exists public.profile_registration_ips;
