alter table public.employee_profiles drop constraint if exists employee_profiles_role_check;
alter table public.employee_profiles add constraint employee_profiles_role_check
  check (role = any (array['employee','admin','hospital_management','hospital_president','welfare_manager']::text[]));
