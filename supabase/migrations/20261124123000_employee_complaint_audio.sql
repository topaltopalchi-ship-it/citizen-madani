alter table public.employee_complaints
  add column if not exists audio_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-complaint-audio',
  'employee-complaint-audio',
  false,
  15728640,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Employees upload own complaint audio" on storage.objects;
create policy "Employees upload own complaint audio"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'employee-complaint-audio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins and hospital leadership read complaint audio" on storage.objects;
create policy "Admins and hospital leadership read complaint audio"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'employee-complaint-audio'
  and exists (
    select 1
    from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('admin', 'hospital_president', 'hospital_management')
  )
);
