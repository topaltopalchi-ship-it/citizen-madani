-- Matches migration 20261125190021_vendor_marketplace_core applied to project.
create extension if not exists pgcrypto;
create table if not exists public.vendor_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 shop_name text not null default '', description text not null default '',
 contact_phone text not null default '', workplace text not null default '',
 cover_image_path text, booth_number integer, category text not null default '',
 updated_at timestamptz not null default now(),
 constraint vendor_profiles_booth_number_check check(booth_number is null or booth_number>0)
);
alter table public.vendor_profiles enable row level security;
grant select,insert,update on public.vendor_profiles to authenticated;
drop policy if exists "Authenticated users can view vendor booths" on public.vendor_profiles;
create policy "Authenticated users can view vendor booths" on public.vendor_profiles for select to authenticated using(true);
drop policy if exists "Active vendors update own booth profile" on public.vendor_profiles;
create policy "Active vendors update own booth profile" on public.vendor_profiles for update to authenticated
using(user_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active))
with check(user_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active));
create table if not exists public.vendor_products (
 id uuid primary key default gen_random_uuid(), vendor_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 160), description text not null default '',
 price numeric(14,2) check(price is null or price>=0), image_path text, is_available boolean not null default true,
 installment_enabled boolean not null default false, installment_count integer not null default 3 check(installment_count between 2 and 24),
 installment_down_payment_percent integer not null default 0 check(installment_down_payment_percent between 0 and 100),
 installment_interval_days integer not null default 30 check(installment_interval_days between 1 and 365),
 created_at timestamptz not null default now()
);
create index if not exists vendor_products_vendor_created_idx on public.vendor_products(vendor_id,created_at desc);
create index if not exists vendor_products_available_created_idx on public.vendor_products(is_available,created_at desc);
alter table public.vendor_products enable row level security;
grant select,insert,update,delete on public.vendor_products to authenticated;
drop policy if exists "Authenticated users view available vendor products" on public.vendor_products;
create policy "Authenticated users view available vendor products" on public.vendor_products for select to authenticated using(is_available or vendor_id=(select auth.uid()));
drop policy if exists "Active vendors manage own products" on public.vendor_products;
create policy "Active vendors manage own products" on public.vendor_products for all to authenticated
using(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active))
with check(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active));
create table if not exists public.marketplace_orders (
 id uuid primary key default gen_random_uuid(), buyer_id uuid not null references auth.users(id) on delete cascade,
 vendor_id uuid not null references auth.users(id) on delete cascade, product_id uuid references public.vendor_products(id) on delete set null,
 product_title text not null, quantity integer not null check(quantity between 1 and 999),
 unit_price numeric(14,2), total_price numeric(14,2), buyer_name text not null, buyer_phone text not null,
 delivery_method text not null default 'هماهنگی با غرفه‌دار', delivery_note text not null default '',
 status text not null default 'pending' check(status in('pending','accepted','rejected','preparing','ready','completed','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists marketplace_orders_buyer_created_idx on public.marketplace_orders(buyer_id,created_at desc);
create index if not exists marketplace_orders_vendor_created_idx on public.marketplace_orders(vendor_id,created_at desc);
alter table public.marketplace_orders enable row level security;
grant select,insert,update on public.marketplace_orders to authenticated;
create or replace function public.is_citizen_admin() returns boolean language sql stable security invoker set search_path=''
as $$ select public.is_citizen_madani_admin(); $$;
revoke all on function public.is_citizen_admin() from public,anon;
grant execute on function public.is_citizen_admin() to authenticated;
alter table public.employee_profiles drop constraint if exists employee_profiles_role_check;
alter table public.employee_profiles add constraint employee_profiles_role_check
check(role=any(array['employee','admin','hospital_management','hospital_president','welfare_manager','vendor']::text[]));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vendor-assets','vendor-assets',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('marketplace-payment-receipts','marketplace-payment-receipts',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Vendors upload own booth assets" on storage.objects;
create policy "Vendors upload own booth assets" on storage.objects for insert to authenticated
with check(bucket_id='vendor-assets' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active));
drop policy if exists "Vendors update own booth assets" on storage.objects;
create policy "Vendors update own booth assets" on storage.objects for update to authenticated
using(bucket_id='vendor-assets' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check(bucket_id='vendor-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Vendors delete own booth assets" on storage.objects;
create policy "Vendors delete own booth assets" on storage.objects for delete to authenticated
using(bucket_id='vendor-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
