-- Add welfare partner image support and allow active welfare managers to manage offers.
-- This migration is additive: it preserves all existing welfare partner records.

alter table public.welfare_partners
  add column if not exists image_path text;

drop policy if exists "Welfare managers manage welfare partners" on public.welfare_partners;
create policy "Welfare managers manage welfare partners"
on public.welfare_partners for all to authenticated
using (exists (
  select 1 from public.employee_profiles p
  where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
))
with check (exists (
  select 1 from public.employee_profiles p
  where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
));

drop policy if exists "Admins manage all welfare partners" on public.welfare_partners;
create policy "Admins manage all welfare partners"
on public.welfare_partners for all to authenticated
using (is_citizen_madani_admin())
with check (is_citizen_madani_admin());

drop policy if exists "Welfare managers upload partner images" on storage.objects;
create policy "Welfare managers upload partner images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = 'welfare'
  and (is_citizen_madani_admin() or exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
  ))
);

drop policy if exists "Welfare managers update partner images" on storage.objects;
create policy "Welfare managers update partner images"
on storage.objects for update to authenticated
using (
  bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = 'welfare'
  and (is_citizen_madani_admin() or exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
  ))
)
with check (
  bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = 'welfare'
  and (is_citizen_madani_admin() or exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
  ))
);

drop policy if exists "Welfare managers delete partner images" on storage.objects;
create policy "Welfare managers delete partner images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = 'welfare'
  and (is_citizen_madani_admin() or exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.role = 'welfare_manager' and p.is_active = true
  ))
);
