-- Employee-facing welfare contracts managed by active welfare managers and admins.
create table if not exists public.welfare_contracts (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'فروشگاه‌ها',
  title text not null,
  description text not null default '',
  discount_text text not null default '',
  image_path text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.welfare_contracts
  add column if not exists category text not null default 'فروشگاه‌ها',
  add column if not exists title text not null default '',
  add column if not exists description text not null default '',
  add column if not exists discount_text text not null default '',
  add column if not exists image_path text not null default '',
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now();

alter table public.welfare_contracts enable row level security;
grant select, insert, update, delete on public.welfare_contracts to authenticated;

drop policy if exists "Active employees read welfare contracts" on public.welfare_contracts;
create policy "Active employees read welfare contracts"
on public.welfare_contracts for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);
drop policy if exists "Only active staff read welfare contracts" on public.welfare_contracts;
create policy "Only active staff read welfare contracts"
on public.welfare_contracts as restrictive for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);

drop policy if exists "Welfare managers manage contracts" on public.welfare_contracts;
create policy "Welfare managers manage contracts"
on public.welfare_contracts for all to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
)
with check (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);
drop policy if exists "Only active welfare managers can change contracts" on public.welfare_contracts;
drop policy if exists "Only active welfare managers insert contracts" on public.welfare_contracts;
drop policy if exists "Only active welfare managers update contracts" on public.welfare_contracts;
drop policy if exists "Only active welfare managers delete contracts" on public.welfare_contracts;
create policy "Only active welfare managers insert contracts"
on public.welfare_contracts as restrictive for insert to authenticated
with check (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);
create policy "Only active welfare managers update contracts"
on public.welfare_contracts as restrictive for update to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
)
with check (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);
create policy "Only active welfare managers delete contracts"
on public.welfare_contracts as restrictive for delete to authenticated
using (
  exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('welfare-contracts', 'welfare-contracts', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Welfare managers upload contract images" on storage.objects;
create policy "Welfare managers upload contract images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);

drop policy if exists "Welfare managers update contract images" on storage.objects;
create policy "Welfare managers update contract images"
on storage.objects for update to authenticated
using (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
)
with check (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);

drop policy if exists "Welfare managers delete contract images" on storage.objects;
create policy "Welfare managers delete contract images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);


drop policy if exists "Only active welfare managers upload contract images" on storage.objects;
create policy "Only active welfare managers upload contract images"
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);

drop policy if exists "Only active welfare managers update contract images" on storage.objects;
create policy "Only active welfare managers update contract images"
on storage.objects as restrictive for update to authenticated
using (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
)
with check (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);

drop policy if exists "Only active welfare managers delete contract images" on storage.objects;
create policy "Only active welfare managers delete contract images"
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id = 'welfare-contracts'
  and (storage.foldername(name))[1] = 'contracts'
  and exists (
    select 1 from public.employee_profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('welfare_manager', 'admin')
  )
);
