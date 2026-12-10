-- Foundational booth tables are created here because subsequent migrations depend on them.
create table if not exists public.vendor_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 shop_name text not null default '', description text not null default '',
 contact_phone text not null default '', workplace text not null default '',
 cover_image_path text, booth_number integer, category text not null default '',
 updated_at timestamptz not null default now()
);
create table if not exists public.vendor_products (
 id uuid primary key default gen_random_uuid(),
 vendor_id uuid not null references auth.users(id) on delete cascade,
 title text not null, description text not null default '',
 price numeric(14,2), image_path text, is_available boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.vendor_profiles enable row level security;
alter table public.vendor_products enable row level security;
grant select,insert,update on public.vendor_profiles to authenticated;
grant select,insert,update,delete on public.vendor_products to authenticated;

alter table public.vendor_profiles add column if not exists booth_number integer;
alter table public.vendor_profiles add column if not exists category text not null default '';
grant insert on public.vendor_account_reviews to authenticated;
drop policy if exists "Vendors submit own registration request" on public.vendor_account_reviews;
create policy "Vendors submit own registration request" on public.vendor_account_reviews
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and lower(email) = lower(coalesce((select auth.jwt()->>'email'), ''))
  and status = 'pending'
  and booth_number is null
  and category = ''
  and reviewed_at is null
  and reviewed_by is null
);
drop policy if exists "Vendors upload own booth assets" on storage.objects;
create policy "Vendors upload own booth assets" on storage.objects
for insert to authenticated
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Vendors update own booth assets" on storage.objects;
create policy "Vendors update own booth assets" on storage.objects
for update to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Vendors delete own booth assets" on storage.objects;
create policy "Vendors delete own booth assets" on storage.objects
for delete to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
