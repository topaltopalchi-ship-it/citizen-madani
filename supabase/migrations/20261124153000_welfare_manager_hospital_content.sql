alter table public.announcements
  add column if not exists category text not null default 'عمومی',
  add column if not exists created_by uuid references auth.users(id) on delete set null;

drop policy if exists "welfare managers manage content announcements" on public.announcements;
create policy "welfare managers manage content announcements"
on public.announcements for all to authenticated
using (
  exists (
    select 1 from public.employee_profiles ep
    where ep.id = (select auth.uid())
      and ep.role = 'welfare_manager'
      and ep.is_active = true
  )
)
with check (
  exists (
    select 1 from public.employee_profiles ep
    where ep.id = (select auth.uid())
      and ep.role = 'welfare_manager'
      and ep.is_active = true
  )
);
drop policy if exists "published announcements readable" on public.announcements;
create policy "published announcements readable"
on public.announcements for select to authenticated
using (
  is_published = true
  or is_citizen_admin()
  or exists (
    select 1 from public.employee_profiles ep
    where ep.id = (select auth.uid())
      and ep.role = 'welfare_manager'
      and ep.is_active = true
  )
);