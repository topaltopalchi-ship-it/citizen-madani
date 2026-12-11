-- Return aggregate enrollment counts without exposing participant identities.
-- Review-only migration: never applied to the production Supabase project.

create or replace function public.education_session_enrollment_summary()
returns table (
  session_id uuid,
  enrolled_count bigint,
  remaining_capacity integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    count(e.id) filter (where e.status = 'enrolled') as enrolled_count,
    case
      when s.capacity is null then null
      else greatest(
        0,
        s.capacity - count(e.id) filter (where e.status = 'enrolled')
      )::integer
    end as remaining_capacity
  from public.education_sessions s
  join public.education_courses c on c.id = s.course_id
  left join public.education_enrollments e on e.session_id = s.id
  where public.education_is_manager()
     or public.education_can_access_course(c.id)
  group by s.id, s.capacity;
$$;

revoke all on function public.education_session_enrollment_summary() from public, anon;
grant execute on function public.education_session_enrollment_summary() to authenticated;
