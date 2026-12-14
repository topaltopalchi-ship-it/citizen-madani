-- Allow authenticated admins to update employee education groups.
-- Row-level security remains enabled; the existing admin-only UPDATE policy
-- continues to restrict which rows can be changed.
grant update on table public.employee_profiles to authenticated;
