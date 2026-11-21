create or replace function public.create_employee_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.employee_profiles (id, display_name, is_active, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'کارمند'),
    false,
    'employee'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_employee_profile() from public, anon, authenticated;