-- Allow active hospital presidents and admins to read employee complaints.
-- The restrictive policy prevents any older permissive SELECT policy from widening access.
alter table public.employee_complaints enable row level security;

grant select on table public.employee_complaints to authenticated;

drop policy if exists "Hospital leadership read employee complaints" on public.employee_complaints;
create policy "Hospital leadership read employee complaints"
on public.employee_complaints
for select
to authenticated
using (
  exists (
    select 1
    from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('admin', 'hospital_president')
  )
);

drop policy if exists "Only active hospital leadership can read employee complaints" on public.employee_complaints;
create policy "Only active hospital leadership can read employee complaints"
on public.employee_complaints
as restrictive
for select
to authenticated
using (
  exists (
    select 1
    from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('admin', 'hospital_president')
  )
);
