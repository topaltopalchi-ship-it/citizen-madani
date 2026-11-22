-- Restrict the management role to the single initially approved manager account.
-- Supabase Auth signs the email claim in the JWT; the profile role and active
-- status remain required as a second authorization check.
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
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active = true
      and lower(coalesce(auth.jwt() ->> 'email', '')) = 'tabrizlialtay@gmail.com'
  );
$$;

revoke all on function public.is_citizen_madani_admin() from public, anon;
grant execute on function public.is_citizen_madani_admin() to authenticated;

comment on function public.is_citizen_madani_admin() is
  'True only for an active profile with admin role whose verified Supabase Auth email is tabrizlialtay@gmail.com. Add a second explicitly approved email through a reviewed migration when authorized.';
