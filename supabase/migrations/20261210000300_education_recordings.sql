-- Secure recording metadata and private Supabase Storage bucket for education sessions.
-- Review in PR before applying to production.

create table if not exists public.education_recordings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.education_sessions(id) on delete restrict,
  egress_id text unique,
  storage_path text not null unique,
  status text not null default 'starting'
    check (status in ('starting','active','stopping','completed','failed')),
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  error_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists education_recordings_session_created_idx
  on public.education_recordings(session_id, created_at desc);

create unique index if not exists education_recordings_one_active_per_session
  on public.education_recordings(session_id)
  where status in ('starting','active','stopping');

alter table public.education_recordings enable row level security;
grant select, insert, update on public.education_recordings to authenticated;
revoke delete on public.education_recordings from authenticated;

drop policy if exists "Education managers manage recordings" on public.education_recordings;
create policy "Education managers manage recordings"
on public.education_recordings for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());

drop policy if exists "Staff read completed eligible recordings" on public.education_recordings;
create policy "Staff read completed eligible recordings"
on public.education_recordings for select to authenticated
using (
  status = 'completed'
  and exists (
    select 1
    from public.education_sessions s
    where s.id = session_id
      and public.education_can_access_course(s.course_id)
  )
);

-- Private bucket: LiveKit Egress writes via server-side S3 credentials.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('education-recordings', 'education-recordings', false, 2147483648, array['video/mp4'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Eligible staff read education recordings" on storage.objects;
create policy "Eligible staff read education recordings"
on storage.objects for select to authenticated
using (
  bucket_id = 'education-recordings'
  and exists (
    select 1
    from public.education_recordings r
    join public.education_sessions s on s.id = r.session_id
    where r.storage_path = name
      and r.status = 'completed'
      and public.education_can_access_course(s.course_id)
  )
);

drop policy if exists "Education managers read education recordings" on storage.objects;
create policy "Education managers read education recordings"
on storage.objects for select to authenticated
using (
  bucket_id = 'education-recordings'
  and public.education_is_manager()
);


drop policy if exists "Staff read recording state for eligible sessions" on public.education_recordings;
create policy "Staff read recording state for eligible sessions"
on public.education_recordings for select to authenticated
using (
  status in ('starting','active','stopping')
  and exists (
    select 1
    from public.education_sessions s
    where s.id = session_id
      and public.education_can_access_course(s.course_id)
  )
);
