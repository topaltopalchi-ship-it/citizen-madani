-- New Auth users must be reviewed before they receive employee access.
-- Existing profiles are intentionally untouched; only profiles created by this
-- trigger after this migration are inserted as inactive.
create or replace function public.create_employee_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.employee_profiles (id, display_name, is_active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'کارمند'),
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

comment on function public.create_employee_profile() is
  'Creates new employee profiles as inactive until an authorized manager reviews and activates the account.';
