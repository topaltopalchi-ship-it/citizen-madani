-- Preserve out-of-order LiveKit attendance events and serialize per participant/session.
-- Additive: does not delete or rewrite historical event rows or attendance records.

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
  profile_audience text;
  session_status text;
  course_audience text;
  course_status text;
  inserted_event_id text;
  attendance_row public.education_attendance%rowtype;
  pending_leave timestamptz;
  next_duration integer;
  attendance_exists boolean;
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

  -- Serialize all events for one participant in one session, including concurrent webhook retries.
  perform pg_advisory_xact_lock(hashtextextended(p_session_id::text || ':' || p_user_id::text, 0));

  select p.role, p.is_active, p.education_audience
    into profile_role, profile_active, profile_audience
  from public.employee_profiles p
  where p.id = p_user_id;

  if not found then
    return 'ignored_unknown_user';
  end if;

  select s.status, c.audience, c.status
    into session_status, course_audience, course_status
  from public.education_sessions s
  join public.education_courses c on c.id = s.course_id
  where s.id = p_session_id;

  if not found then
    return 'ignored_unknown_session';
  end if;

  if exists (
    select 1 from public.education_attendance_events e
    where e.event_id = p_event_id
  ) then
    return 'duplicate';
  end if;

  if p_event_type = 'participant_joined' then
    if profile_active is distinct from true
       or session_status not in ('scheduled','live') then
      return 'ignored_not_eligible';
    end if;

    if profile_role not in ('admin','education_manager') then
      if profile_role <> 'employee' then
        return 'ignored_not_eligible';
      end if;

      if not exists (
        select 1 from public.education_enrollments e
        where e.session_id = p_session_id
          and e.user_id = p_user_id
          and e.status = 'enrolled'
      ) then
        return 'ignored_not_enrolled';
      end if;

      if course_status <> 'published'
         or not (course_audience = 'all' or course_audience = profile_audience) then
        return 'ignored_not_eligible';
      end if;
    end if;
  end if;

  insert into public.education_attendance_events(event_id,session_id,user_id,event_type,occurred_at)
  values (p_event_id,p_session_id,p_user_id,p_event_type,p_occurred_at)
  on conflict (event_id) do nothing
  returning event_id into inserted_event_id;

  if inserted_event_id is null then
    return 'duplicate';
  end if;

  select *
    into attendance_row
  from public.education_attendance a
  where a.session_id = p_session_id
    and a.user_id = p_user_id
  for update;
  attendance_exists := found;

  if p_event_type = 'participant_joined' then
    if attendance_exists then
      if attendance_row.left_at is null then
        return 'already_present';
      end if;
      if p_occurred_at <= attendance_row.left_at then
        return 'ignored_stale_join';
      end if;
    end if;

    -- A leave webhook may have arrived first. Pair the earliest later leave with this join.
    select e.occurred_at
      into pending_leave
    from public.education_attendance_events e
    where e.session_id = p_session_id
      and e.user_id = p_user_id
      and e.event_type = 'participant_left'
      and e.occurred_at >= p_occurred_at
      and (not attendance_exists or e.occurred_at > coalesce(attendance_row.left_at, '-infinity'::timestamptz))
    order by e.occurred_at asc, e.event_id asc
    limit 1;

    next_duration := coalesce(attendance_row.duration_seconds, 0);
    if pending_leave is not null then
      next_duration := least(
        2147483647::numeric,
        next_duration::numeric
          + greatest(0::numeric, floor(extract(epoch from (pending_leave - p_occurred_at))))
      )::integer;
    end if;

    insert into public.education_attendance(session_id,user_id,joined_at,left_at,duration_seconds)
    values (p_session_id,p_user_id,p_occurred_at,pending_leave,next_duration)
    on conflict (session_id,user_id) do update
      set joined_at = excluded.joined_at,
          left_at = excluded.left_at,
          duration_seconds = excluded.duration_seconds;

    if pending_leave is not null then
      return 'joined_and_left';
    end if;
    return 'joined';
  end if;

  if not attendance_exists or attendance_row.left_at is not null then
    return 'queued_leave';
  end if;

  if p_occurred_at < attendance_row.joined_at then
    return 'ignored_stale_leave';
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
    and a.left_at is null;

  return 'left';
end;
$$;

revoke all on function public.education_process_attendance_event(text,uuid,uuid,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.education_process_attendance_event(text,uuid,uuid,text,timestamptz)
  to service_role;
