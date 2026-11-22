-- Complete self-service employee registration with a required private profile photo.
alter table public.employee_profiles
  add column if not exists first_name text,
  add column if not exists last_name text;

alter table public.employee_profiles
  drop constraint if exists employee_profiles_registration_names_check;
alter table public.employee_profiles
  add constraint employee_profiles_registration_names_check
  check (
    (first_name is null or char_length(btrim(first_name)) between 1 and 80)
    and (last_name is null or char_length(btrim(last_name)) between 1 and 100)
  );

create or replace function public.submit_employee_registration(
  p_first_name text,
  p_last_name text,
  p_department text,
  p_job_title text,
  p_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_first_name is null or char_length(btrim(p_first_name)) not between 1 and 80
     or p_last_name is null or char_length(btrim(p_last_name)) not between 1 and 100
     or p_department is null or char_length(btrim(p_department)) not between 2 and 120
     or p_job_title is null or char_length(btrim(p_job_title)) not between 2 and 120 then
    raise exception 'اطلاعات پرسنلی کامل و معتبر نیست' using errcode = '22023';
  end if;

  if p_avatar_path is null
     or p_avatar_path !~ ('^' || v_uid::text || '/[^/]+$')
     or not exists (
       select 1 from storage.objects o
       where o.bucket_id = 'employee-profile-photos'
         and o.name = p_avatar_path
         and o.owner_id = v_uid::text
         and o.metadata ->> 'mimetype' in ('image/jpeg','image/png','image/webp')
         and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 5242880
     ) then
    raise exception 'بارگذاری عکس پروفایل معتبر الزامی است' using errcode = '22023';
  end if;

  update public.employee_profiles
  set first_name = btrim(p_first_name),
      last_name = btrim(p_last_name),
      display_name = btrim(p_first_name) || ' ' || btrim(p_last_name),
      department = btrim(p_department),
      job_title = btrim(p_job_title),
      avatar_path = p_avatar_path,
      is_active = false,
      updated_at = now()
  where id = v_uid
    and role = 'employee';

  if not found then
    raise exception 'پرونده ثبت‌نام قابل تکمیل نیست' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.submit_employee_registration(text,text,text,text,text) from public, anon;
grant execute on function public.submit_employee_registration(text,text,text,text,text) to authenticated;

-- These functions are trigger-only and must not be callable through PostgREST RPC.
revoke all on function public.create_employee_profile() from public, anon, authenticated;
revoke all on function public.audit_welfare_partner_changes() from public, anon, authenticated;
