-- Private employee heartfelt messages. Only hospital management and the hospital president can read them.
alter table public.employee_profiles
  drop constraint if exists employee_profiles_role_check;

alter table public.employee_profiles
  add constraint employee_profiles_role_check
  check (role = any (array['employee'::text, 'admin'::text, 'hospital_management'::text, 'hospital_president'::text]));

create table if not exists public.heartfelt_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.employee_profiles(id) on delete cascade,
  body text,
  audio_path text,
  created_at timestamptz not null default now(),
  constraint heartfelt_messages_body_length check (body is null or char_length(body) <= 5000),
  constraint heartfelt_messages_has_content check (
    nullif(btrim(body), '') is not null or audio_path is not null
  ),
  constraint heartfelt_messages_audio_owner_path check (
    audio_path is null or audio_path like sender_id::text || '/%'
  )
);

alter table public.heartfelt_messages enable row level security;
grant select, insert on public.heartfelt_messages to authenticated;

create policy "Active employees submit heartfelt messages"
on public.heartfelt_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_citizen_madani_active_employee()
  and (nullif(btrim(body), '') is not null or audio_path is not null)
);

create policy "Hospital leadership reads heartfelt messages"
on public.heartfelt_messages for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('hospital_management', 'hospital_president')
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'staff-heartfelt-audio',
  'staff-heartfelt-audio',
  false,
  10485760,
  array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Employees upload own heartfelt audio"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'staff-heartfelt-audio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_citizen_madani_active_employee()
);

create policy "Hospital leadership reads heartfelt audio"
on storage.objects for select to authenticated
using (
  bucket_id = 'staff-heartfelt-audio'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('hospital_management', 'hospital_president')
  )
  and exists (
    select 1 from public.heartfelt_messages h
    where h.audio_path = objects.name
  )
);

create policy "Employees delete unlinked heartfelt audio"
on storage.objects for delete to authenticated
using (
  bucket_id = 'staff-heartfelt-audio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_citizen_madani_active_employee()
  and not exists (
    select 1 from public.heartfelt_messages h
    where h.audio_path = objects.name
  )
);
