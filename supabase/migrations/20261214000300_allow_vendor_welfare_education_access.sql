-- Vendors and welfare managers are hospital staff and can attend published
-- non-physician or all-staff courses. Existing physician-only restrictions remain.
create or replace function public.education_can_access_course(target_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.employee_profiles p
    join public.education_courses c on c.id = target_course_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and (
        p.role in ('admin','education_manager')
        or (
          c.status = 'published'
          and (
            c.audience = 'all'
            or c.audience = p.education_audience
            or (
              p.role in ('vendor','welfare_manager')
              and c.audience = 'non_physicians'
            )
          )
          and p.role in ('employee','vendor','welfare_manager')
        )
      )
  );
$function$;
