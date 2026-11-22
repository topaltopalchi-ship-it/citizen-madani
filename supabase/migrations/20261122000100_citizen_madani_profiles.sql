-- Citizen Madani: profiles and administrator approval
-- Safe for existing auth.users: this migration never creates, deletes, or changes passwords.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'staff' check (role in ('admin','staff')),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_citizen_madani_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'tabrizlialtay@gmail.com';
$$;

revoke all on function public.is_citizen_madani_admin() from public;
grant execute on function public.is_citizen_madani_admin() to authenticated;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_citizen_madani_admin()));

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
on public.profiles for update to authenticated
using ((select public.is_citizen_madani_admin()))
with check ((select public.is_citizen_madani_admin()));

create or replace function public.handle_new_citizen_madani_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role, approved)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when lower(new.email) = 'tabrizlialtay@gmail.com' then 'admin' else 'staff' end,
    lower(new.email) = 'tabrizlialtay@gmail.com'
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case when excluded.email = 'tabrizlialtay@gmail.com' then 'admin' else public.profiles.role end,
        approved = case when excluded.email = 'tabrizlialtay@gmail.com' then true else public.profiles.approved end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_citizen_madani on auth.users;
create trigger on_auth_user_created_citizen_madani
after insert on auth.users
for each row execute procedure public.handle_new_citizen_madani_user();

-- Backfill profiles for existing accounts, including the already-existing administrator.
insert into public.profiles (id, email, full_name, role, approved)
select
  id,
  lower(email),
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  case when lower(email) = 'tabrizlialtay@gmail.com' then 'admin' else 'staff' end,
  lower(email) = 'tabrizlialtay@gmail.com'
from auth.users
where email is not null
on conflict (id) do update
set email = excluded.email,
    role = case when excluded.email = 'tabrizlialtay@gmail.com' then 'admin' else public.profiles.role end,
    approved = case when excluded.email = 'tabrizlialtay@gmail.com' then true else public.profiles.approved end;
