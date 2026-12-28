-- Recordings of the phone consultant's calls, kept in the account of the person who
-- asked for the call. Private bucket; objects are named <user id>/<call id>/<file>.wav,
-- and only that user may read, add or delete them. No update policy: a recording never changes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('call-recordings', 'call-recordings', false, 52428800, array['audio/wav'])
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['audio/wav'];

drop policy if exists call_recordings_read_own on storage.objects;
create policy call_recordings_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'call-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists call_recordings_insert_own on storage.objects;
create policy call_recordings_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'call-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists call_recordings_delete_own on storage.objects;
create policy call_recordings_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'call-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
