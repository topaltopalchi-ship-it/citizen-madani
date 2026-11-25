-- marketplace_orders is required by the installment schema that follows.
create table if not exists public.marketplace_orders (
 id uuid primary key default gen_random_uuid(),
 buyer_id uuid not null references auth.users(id) on delete cascade,
 vendor_id uuid not null references auth.users(id) on delete cascade,
 product_id uuid references public.vendor_products(id) on delete set null,
 product_title text not null, quantity integer not null check(quantity between 1 and 999),
 unit_price numeric(14,2), total_price numeric(14,2), buyer_name text not null,
 buyer_phone text not null, delivery_method text not null default 'هماهنگی با غرفه‌دار',
 delivery_note text not null default '',
 status text not null default 'pending' check(status in('pending','accepted','rejected','preparing','ready','completed','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.marketplace_orders enable row level security;
grant select,insert,update on public.marketplace_orders to authenticated;

alter table public.vendor_products
  add column if not exists installment_enabled boolean not null default false,
  add column if not exists installment_count integer not null default 3,
  add column if not exists installment_down_payment_percent integer not null default 0,
  add column if not exists installment_interval_days integer not null default 30;

alter table public.vendor_products
  drop constraint if exists vendor_products_installment_count_check,
  add constraint vendor_products_installment_count_check check (installment_count between 2 and 24),
  drop constraint if exists vendor_products_installment_down_payment_check,
  add constraint vendor_products_installment_down_payment_check check (installment_down_payment_percent between 0 and 100),
  drop constraint if exists vendor_products_installment_interval_check,
  add constraint vendor_products_installment_interval_check check (installment_interval_days between 1 and 365);

alter table public.marketplace_orders
  add column if not exists payment_mode text not null default 'cash',
  add column if not exists installment_count integer not null default 1;

alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_payment_mode_check,
  add constraint marketplace_orders_payment_mode_check check (payment_mode in ('cash','installment')),
  drop constraint if exists marketplace_orders_installment_count_check,
  add constraint marketplace_orders_installment_count_check check (installment_count between 1 and 24);

create table if not exists public.marketplace_installments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  installment_number integer not null check (installment_number between 1 and 24),
  amount numeric(14,2) not null check (amount >= 0),
  due_date date not null,
  status text not null default 'unpaid' check (status in ('unpaid','awaiting_review','paid','rejected')),
  created_at timestamptz not null default now(),
  unique(order_id, installment_number)
);
alter table public.marketplace_installments enable row level security;

create table if not exists public.marketplace_installment_payments (
  id uuid primary key default gen_random_uuid(),
  installment_id uuid not null references public.marketplace_installments(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  receipt_path text not null,
  transfer_reference text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  vendor_note text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
alter table public.marketplace_installment_payments enable row level security;

grant select, insert, update on public.marketplace_installments to authenticated;
grant select, insert, update on public.marketplace_installment_payments to authenticated;

drop policy if exists "Buyers view own installments" on public.marketplace_installments;
create policy "Buyers view own installments" on public.marketplace_installments for select to authenticated
using (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.buyer_id=(select auth.uid())));
drop policy if exists "Vendors view own order installments" on public.marketplace_installments;
create policy "Vendors view own order installments" on public.marketplace_installments for select to authenticated
using (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers create installments for own order" on public.marketplace_installments;
create policy "Buyers create installments for own order" on public.marketplace_installments for insert to authenticated
with check (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.buyer_id=(select auth.uid()) and o.payment_mode='installment' and o.installment_count >= installment_number));
drop policy if exists "Vendors update own order installments" on public.marketplace_installments;
create policy "Vendors update own order installments" on public.marketplace_installments for update to authenticated
using (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid())))
with check (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid())));

drop policy if exists "Buyers view own installment payments" on public.marketplace_installment_payments;
create policy "Buyers view own installment payments" on public.marketplace_installment_payments for select to authenticated
using (buyer_id=(select auth.uid()));
drop policy if exists "Vendors view own installment payments" on public.marketplace_installment_payments;
create policy "Vendors view own installment payments" on public.marketplace_installment_payments for select to authenticated
using (exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers submit own installment receipts" on public.marketplace_installment_payments;
create policy "Buyers submit own installment receipts" on public.marketplace_installment_payments for insert to authenticated
with check (buyer_id=(select auth.uid()) and exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.buyer_id=(select auth.uid()) and i.status in ('unpaid','rejected')));
drop policy if exists "Vendors review own installment payments" on public.marketplace_installment_payments;
create policy "Vendors review own installment payments" on public.marketplace_installment_payments for update to authenticated
using (exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid())))
with check (exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid())));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-payment-receipts','marketplace-payment-receipts',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Buyers upload own marketplace payment receipts" on storage.objects;
create policy "Buyers upload own marketplace payment receipts" on storage.objects for insert to authenticated
with check (bucket_id='marketplace-payment-receipts' and exists(select 1 from public.marketplace_installment_payments p where p.id::text=(storage.foldername(name))[1] and p.buyer_id=(select auth.uid())));
drop policy if exists "Buyers and vendors read marketplace payment receipts" on storage.objects;
create policy "Buyers and vendors read marketplace payment receipts" on storage.objects for select to authenticated
using (bucket_id='marketplace-payment-receipts' and exists(select 1 from public.marketplace_installment_payments p join public.marketplace_installments i on i.id=p.installment_id join public.marketplace_orders o on o.id=i.order_id where p.id::text=(storage.foldername(name))[1] and (p.buyer_id=(select auth.uid()) or o.vendor_id=(select auth.uid()))));
