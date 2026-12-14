-- Allow active administrators and education managers to register their own attendance.
-- Existing role checks, course/session eligibility, phone validation, and attendance data are preserved.

CREATE OR REPLACE FUNCTION public.education_register_session_attendance(p_session_id uuid, p_phone_number text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_active boolean;
  v_audience text;
  v_course_audience text;
  v_course_status text;
  v_session_status text;
  v_phone text := regexp_replace(coalesce(p_phone_number,''), '[^0-9+]', '', 'g');
begin
  if v_user_id is null then raise exception 'برای ثبت حضور ابتدا وارد حساب کاربری شوید.' using errcode='28000'; end if;
  if v_phone !~ '^09[0-9]{9}$' then raise exception 'شماره موبایل باید با فرمت 09xxxxxxxxx وارد شود.' using errcode='22023'; end if;
  select role,is_active,education_audience into v_role,v_active,v_audience
  from public.employee_profiles where id=v_user_id;
  if not found or v_active is distinct from true
     or v_role not in ('employee','vendor','welfare_manager','admin','education_manager') then
    raise exception 'حساب فعال شما مجوز ثبت حضور در این جلسه را ندارد.' using errcode='42501';
  end if;
  select s.status,c.audience,c.status into v_session_status,v_course_audience,v_course_status
  from public.education_sessions s join public.education_courses c on c.id=s.course_id
  where s.id=p_session_id;
  if not found then raise exception 'جلسه آموزشی پیدا نشد.' using errcode='P0002'; end if;
  if v_session_status not in ('scheduled','live') or v_course_status <> 'published' then
    raise exception 'این جلسه در حال حاضر برای ثبت حضور فعال نیست.' using errcode='42501';
  end if;
  if v_role not in ('admin','education_manager')
     and not (
       v_course_audience='all'
       or v_course_audience=v_audience
       or (v_role in ('vendor','welfare_manager') and v_course_audience='non_physicians')
     ) then
    raise exception 'این جلسه برای گروه آموزشی حساب شما قابل ثبت حضور نیست.' using errcode='42501';
  end if;
  insert into public.education_attendance(session_id,user_id,joined_at,left_at,duration_seconds,phone_number)
  values(p_session_id,v_user_id,now(),null,0,v_phone)
  on conflict(session_id,user_id) do update
    set phone_number=excluded.phone_number;
  return 'registered';
end;
$function$;

revoke all on function public.education_register_session_attendance(uuid,text) from public;
revoke all on function public.education_register_session_attendance(uuid,text) from anon;
grant execute on function public.education_register_session_attendance(uuid,text) to authenticated;