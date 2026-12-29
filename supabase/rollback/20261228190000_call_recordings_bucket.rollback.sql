-- Rollback for 20261228190000_call_recordings_bucket.sql.
-- Closes all access. The bucket itself can only be removed through the Storage API once
-- it is empty, so that stored recordings are never orphaned by SQL.
drop policy if exists call_recordings_read_own on storage.objects;
drop policy if exists call_recordings_insert_own on storage.objects;
drop policy if exists call_recordings_delete_own on storage.objects;
