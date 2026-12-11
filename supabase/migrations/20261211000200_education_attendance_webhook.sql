-- Server-authoritative, idempotent attendance events from verified LiveKit webhooks.
-- Apply only after review; never run against production from this workflow.

create table if not exists public.education_attendance_events (
  event_id text primary key,
  session_id uuid not null references public.education_sessions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('participant_joined','participant_left')),
  occurred_at timestamptz not null,
  processed_at timestamptz not null default now()
);

alter table public.education_attendance_events enable row level security;
revoke all on public.education_attendance_events from public, anon, authenticated, service_role;

create or replace function public.education_process_attendance_event(
  p_event_id text,
  p_session_id uuid,
  p_user_id uuid,
  p_event_type text,
  p_occurred_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_role text;
  profile_active boolean;
  session_status text;
  inserted_event_id text;
  affected_rows integer;
begin
  if p_event_id is null or char_length(p_event_id) not between 1 and 128
     or p_session_id is null or p_user_id is null or p_occurred_at is null
     or p_event_type is null
     or p_event_type not in ('participant_joined','participant_left') then
    raise exception 'Invalid attendance event' using errcode = '22023';
  end if;

  if p_occurred_at > now() + interval '5 minutes' then
    raise exception 'Attendance event timestamp is in the future' using errcode = '22023';
  end if;

  select p.role, p.is_active
    into profile_role, profile_active
  from public.employee_profiles p
  where p.id = p_user_id;

  if not found then
    return 'ignored_unknown_user';
  end if;

  select s.status
    into session_status
  from public.education_sessions s
  where s.id = p_session_id;

  if not found then
    return 'ignored_unknown_session';
  end if;

  if exists (select 1 from public.education_attendance_events e where e.event_id = p_event_id) then
    return 'duplicate';
  end if;

  if p_event_type = 'participant_joined' then
    if profile_active is distinct from true
       or session_status not in ('scheduled','live') then
      return 'ignored_not_eligible';
    end if;

    if profile_role not in ('admin','education_manager') then
      if profile_role <> 'employee' or not exists (
        select 1
        from public.education_enrollments e
        where e.session_id = p_session_id
          and e.user_id = p_user_id
          and e.status = 'enrolled'
      ) then
        return 'ignored_not_enrolled';
      end if;
    end if;
  elsif not exists (
    select 1
    from public.education_attendance a
    where a.session_id = p_session_id
      and a.user_id = p_user_id
      and a.left_at is null
  ) then
    return 'ignored_no_open_attendance';
  end if;

  insert into public.education_attendance_events(event_id,session_id,user_id,event_type,occurred_at)
  values (p_event_id,p_session_id,p_user_id,p_event_type,p_occurred_at)
  on conflict (event_id) do nothing
  returning event_id into inserted_event_id;

  if inserted_event_id is null then
    return 'duplicate';
  end if;

  if p_event_type = 'participant_joined' then
    insert into public.education_attendance(session_id,user_id,joined_at,left_at,duration_seconds)
    values (p_session_id,p_user_id,p_occurred_at,null,0)
    on conflict (session_id,user_id) do update
      set joined_at = excluded.joined_at,
          left_at = null
      where public.education_attendance.left_at is not null;

    get diagnostics affected_rows = row_count;
    if affected_rows = 0 then
      return 'already_present';
    end if;
    return 'joined';
  end if;

  update public.education_attendance a
  set duration_seconds = least(
        2147483647::numeric,
        a.duration_seconds::numeric
          + greatest(0::numeric, floor(extract(epoch from (p_occurred_at - a.joined_at))))
      )::integer,
      left_at = p_occurred_at
  where a.session_id = p_session_id
    and a.user_id = p_user_id
    and a.left_at is null
    and p_occurred_at >= a.joined_at;

  get diagnostics affected_rows = row_count;
  if affected_rows = 0 then
    return 'ignored_stale_leave';
  end if;
  return 'left';
end;
$$;

revoke all on function public.education_process_attendance_event(text,uuid,uuid,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.education_process_attendance_event(text,uuid,uuid,text,timestamptz)
  to service_role;
