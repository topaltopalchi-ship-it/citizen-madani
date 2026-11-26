-- Require the approved manager email to be confirmed in Supabase Auth.
-- Keep the active employee profile and admin role checks in place.
create or replace function public.is_citizen_madani_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_profiles p
    join auth.users u on u.id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active = true
      and lower(u.email) = 'tabrizlialtay@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.is_citizen_madani_admin() from public, anon;
grant execute on function public.is_citizen_madani_admin() to authenticated;

comment on function public.is_citizen_madani_admin() is
  'True only for the active admin profile belonging to the confirmed Supabase Auth account tabrizlialtay@gmail.com.';
