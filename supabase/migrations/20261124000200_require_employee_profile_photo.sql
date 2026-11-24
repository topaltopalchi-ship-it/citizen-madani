drop policy if exists "employees update own profile photo path" on public.employee_profiles;
create policy "employees update own profile photo path" on public.employee_profiles
for update to authenticated
using (id = (select auth.uid()) and role = 'employee' and is_active = true)
with check (id = (select auth.uid()) and role = 'employee' and is_active = true);
revoke update on public.employee_profiles from authenticated;
grant update (avatar_path) on public.employee_profiles to authenticated;
