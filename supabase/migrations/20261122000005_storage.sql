-- 0005: private file storage
-- One private bucket. There are deliberately NO policies on storage.objects for
-- anon/authenticated, so browsers cannot list, read or upload anything.
-- The Next.js server uses the service-role key (server-only) to upload files and
-- to create short-lived signed links.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'files',
  'files',
  false,
  10485760,  -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Path convention (enforced in lib/storage.ts):
--   properties/{property_id}/{uuid}-{filename}
--   leases/{lease_id}/{uuid}-{filename}
--   maintenance/{maintenance_request_id}/{uuid}-{filename}
--   receipts/{expense_id}/{uuid}-{filename}
