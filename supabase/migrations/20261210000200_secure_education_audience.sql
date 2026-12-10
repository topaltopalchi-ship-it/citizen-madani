-- Secure audience segmentation for Citizen Madani education center.
-- This migration is committed for review only; it is NOT applied to production.

alter table public.employee_profiles
  add column if not exists education_audience text not null default 'unassigned'
  check (education_audience in ('unassigned','physicians','non_physicians'));

create or replace function public.education_is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('admin','education_manager')
  );
$$;

create or replace function public.education_can_access_course(target_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_profiles p
    join public.education_courses c on c.id = target_course_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and (
        p.role in ('admin','education_manager')
        or (
          p.role = 'employee'
          and c.status = 'published'
          and (
            c.audience = 'all'
            or c.audience = p.education_audience
          )
        )
      )
  );
$$;

create or replace function public.prevent_self_education_audience_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.education_audience is distinct from old.education_audience
     and not public.is_citizen_admin() then
    raise exception 'فقط مدیر سامانه می‌تواند گروه آموزشی کارکنان را تعیین کند';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_employee_education_audience on public.employee_profiles;
create trigger protect_employee_education_audience
before update of education_audience on public.employee_profiles
for each row execute function public.prevent_self_education_audience_change();

revoke all on function public.education_is_manager() from public, anon;
revoke all on function public.education_can_access_course(uuid) from public, anon;
grant execute on function public.education_is_manager() to authenticated;
grant execute on function public.education_can_access_course(uuid) to authenticated;

-- Courses: managers administer; staff only see published courses matching their assigned audience.
drop policy if exists "Education managers manage courses" on public.education_courses;
drop policy if exists "Users read published courses for their audience" on public.education_courses;
create policy "Education managers manage courses"
on public.education_courses for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());
create policy "Staff read eligible published courses"
on public.education_courses for select to authenticated
using (
  status = 'published'
  and public.education_can_access_course(id)
);

-- Sessions inherit the audience of their parent course.
drop policy if exists "Education managers manage sessions" on public.education_sessions;
drop policy if exists "Users read sessions of published courses" on public.education_sessions;
create policy "Education managers manage sessions"
on public.education_sessions for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());
create policy "Staff read eligible sessions"
on public.education_sessions for select to authenticated
using (
  exists (
    select 1 from public.education_courses c
    where c.id = course_id
      and c.status = 'published'
      and public.education_can_access_course(c.id)
  )
);

-- Materials inherit the audience of their parent course.
drop policy if exists "Education managers manage materials" on public.education_materials;
drop policy if exists "Users read published materials" on public.education_materials;
create policy "Education managers manage materials"
on public.education_materials for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());
create policy "Staff read eligible published materials"
on public.education_materials for select to authenticated
using (
  is_published = true
  and exists (
    select 1 from public.education_courses c
    where c.id = course_id
      and c.status = 'published'
      and public.education_can_access_course(c.id)
  )
);

-- Enrollments: users can only read/change their own eligible enrollments.
drop policy if exists "Users manage own enrollments" on public.education_enrollments;
create policy "Education managers manage enrollments"
on public.education_enrollments for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());
create policy "Users read own eligible enrollments"
on public.education_enrollments for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.education_sessions s
    where s.id = session_id
      and public.education_can_access_course(s.course_id)
  )
);
create policy "Users enroll in eligible sessions"
on public.education_enrollments for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.education_sessions s
    join public.education_courses c on c.id = s.course_id
    where s.id = session_id
      and c.status = 'published'
      and public.education_can_access_course(c.id)
  )
);
create policy "Users update own eligible enrollments"
on public.education_enrollments for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.education_sessions s
    where s.id = session_id
      and public.education_can_access_course(s.course_id)
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.education_sessions s
    join public.education_courses c on c.id = s.course_id
    where s.id = session_id
      and c.status = 'published'
      and public.education_can_access_course(c.id)
  )
);
create policy "Users cancel own enrollments"
on public.education_enrollments for delete to authenticated
using (user_id = (select auth.uid()));

-- Attendance is private to the participant and education managers.
drop policy if exists "Users read own attendance and managers manage attendance" on public.education_attendance;
drop policy if exists "Managers record attendance" on public.education_attendance;
create policy "Users read own attendance"
on public.education_attendance for select to authenticated
using (user_id = (select auth.uid()));
create policy "Education managers manage attendance"
on public.education_attendance for all to authenticated
using (public.education_is_manager())
with check (public.education_is_manager());
