-- Safe education management, attendance reporting and verifiable certificates.
-- Additive only: no existing course, session, enrollment, attendance or recording rows are deleted.

create index if not exists education_attendance_session_user_idx
  on public.education_attendance(session_id,user_id);
create index if not exists education_recordings_session_created_idx
  on public.education_recordings(session_id,created_at desc);

create table if not exists public.education_certificates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.education_sessions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  verification_token uuid not null unique default gen_random_uuid(),
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(session_id,user_id),
  check (revoked_at is null or revoked_at >= issued_at)
);

alter table public.education_certificates enable row level security;
revoke all on public.education_certificates from anon, authenticated;
grant select on public.education_certificates to authenticated;
grant update (revoked_at) on public.education_certificates to authenticated;

drop policy if exists "Education managers read certificates" on public.education_certificates;
create policy "Education managers read certificates"
  on public.education_certificates for select to authenticated
  using (public.education_is_manager());

drop policy if exists "Users read own active certificates" on public.education_certificates;
create policy "Users read own active certificates"
  on public.education_certificates for select to authenticated
  using (user_id = (select auth.uid()) and revoked_at is null);

drop policy if exists "Education managers revoke certificates" on public.education_certificates;
create policy "Education managers revoke certificates"
  on public.education_certificates for update to authenticated
  using (public.education_is_manager())
  with check (public.education_is_manager());

create or replace function public.education_issue_session_certificates(
  p_session_id uuid,
  p_minimum_attendance_percent integer default 80
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_row public.education_sessions%rowtype;
  issued_count integer := 0;
begin
  if not public.education_is_manager() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_session_id is null or p_minimum_attendance_percent not between 1 and 100 then
    raise exception 'Invalid certificate criteria' using errcode = '22023';
  end if;

  select * into session_row
  from public.education_sessions
  where id = p_session_id
  for update;

  if not found or session_row.status <> 'completed' then
    raise exception 'Session must be completed before certificates can be issued'
      using errcode = '22023';
  end if;

  if session_row.ends_at is null or session_row.ends_at <= session_row.starts_at then
    raise exception 'Session end time is required for attendance-based certificates'
      using errcode = '22023';
  end if;

  with eligible as (
    select a.user_id
    from public.education_attendance a
    join public.employee_profiles p on p.id = a.user_id and p.is_active = true
    where a.session_id = p_session_id
      and a.duration_seconds::numeric >=
        extract(epoch from (session_row.ends_at - session_row.starts_at))
          * p_minimum_attendance_percent / 100
  ), upserted as (
    insert into public.education_certificates(session_id,user_id,issued_by,revoked_at)
    select p_session_id, eligible.user_id, auth.uid(), null
    from eligible
    on conflict(session_id,user_id) do update
      set issued_by = excluded.issued_by,
          issued_at = now(),
          verification_token = gen_random_uuid(),
          revoked_at = null
    returning id
  )
  select count(*)::integer into issued_count from upserted;

  return issued_count;
end;
$$;

revoke all on function public.education_issue_session_certificates(uuid,integer)
  from public, anon;
grant execute on function public.education_issue_session_certificates(uuid,integer)
  to authenticated;

create or replace function public.education_verify_certificate(p_token uuid)
returns table(
  is_valid boolean,
  participant_name text,
  course_title text,
  session_title text,
  issued_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (c.revoked_at is null) as is_valid,
    case when c.revoked_at is null then p.display_name end,
    case when c.revoked_at is null then co.title end,
    case when c.revoked_at is null then s.title end,
    case when c.revoked_at is null then c.issued_at end
  from public.education_certificates c
  join public.employee_profiles p on p.id = c.user_id
  join public.education_sessions s on s.id = c.session_id
  join public.education_courses co on co.id = s.course_id
  where c.verification_token = p_token
  limit 1;
$$;

revoke all on function public.education_verify_certificate(uuid) from public;
grant execute on function public.education_verify_certificate(uuid) to anon, authenticated;


-- Recording access requires enrollment in the exact session, not merely course audience.
create or replace function public.education_is_enrolled_in_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $education_enrollment$
  select exists (
    select 1
    from public.education_enrollments e
    join public.education_sessions s on s.id = e.session_id
    where e.session_id = target_session_id
      and e.user_id = (select auth.uid())
      and e.status = 'enrolled'
      and public.education_can_access_course(s.course_id)
  );
$education_enrollment$;

revoke all on function public.education_is_enrolled_in_session(uuid) from public, anon;
grant execute on function public.education_is_enrolled_in_session(uuid) to authenticated;

-- Managers may archive recordings without deleting their metadata or stored MP4.
alter table public.education_recordings
  add column if not exists archived_at timestamptz;

drop policy if exists "Staff read completed eligible recordings" on public.education_recordings;
drop policy if exists "Eligible staff read education recordings" on public.education_recordings;
create policy "Staff read unarchived completed eligible recordings"
on public.education_recordings for select to authenticated
using (
  status = 'completed'
  and archived_at is null
  and exists (
    select 1 from public.education_sessions s
    where s.id = session_id
      and (public.education_is_manager() or public.education_is_enrolled_in_session(s.id))
  )
);

drop policy if exists "Staff read recording state for eligible sessions" on public.education_recordings;
create policy "Staff read unarchived recording state for eligible sessions"
on public.education_recordings for select to authenticated
using (
  status in ('starting','active','stopping')
  and archived_at is null
  and exists (
    select 1 from public.education_sessions s
    where s.id = session_id
      and (public.education_is_manager() or public.education_is_enrolled_in_session(s.id))
  )
);

drop policy if exists "Eligible staff read education recordings" on storage.objects;
create policy "Eligible staff read unarchived education recordings"
on storage.objects for select to authenticated
using (
  bucket_id = 'education-recordings'
  and exists (
    select 1
    from public.education_recordings r
    join public.education_sessions s on s.id = r.session_id
    where r.storage_path = name
      and r.status = 'completed'
      and r.archived_at is null
      and (public.education_is_manager() or public.education_is_enrolled_in_session(s.id))
  )
);
