create table if not exists public.marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  vendor_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.vendor_products(id) on delete set null,
  product_title text not null,
  quantity integer not null check (quantity between 1 and 999),
  unit_price numeric(14,2),
  total_price numeric(14,2),
  buyer_name text not null,
  buyer_phone text not null,
  delivery_method text not null default 'هماهنگی با غرفه‌دار',
  delivery_note text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','rejected','preparing','ready','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists marketplace_orders_buyer_created_idx on public.marketplace_orders(buyer_id,created_at desc);
create index if not exists marketplace_orders_vendor_created_idx on public.marketplace_orders(vendor_id,created_at desc);
alter table public.marketplace_orders enable row level security;
grant select,insert,update on public.marketplace_orders to authenticated;
drop policy if exists "Employees place own marketplace orders" on public.marketplace_orders;
create policy "Employees place own marketplace orders" on public.marketplace_orders
for insert to authenticated
with check (
  buyer_id = (select auth.uid())
  and exists (select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='employee' and ep.is_active=true)
  and exists (select 1 from public.vendor_products vp where vp.id=product_id and vp.vendor_id=marketplace_orders.vendor_id and vp.is_available=true)
);
drop policy if exists "Buyers view own marketplace orders" on public.marketplace_orders;
create policy "Buyers view own marketplace orders" on public.marketplace_orders
for select to authenticated using (buyer_id=(select auth.uid()));
drop policy if exists "Vendors view orders for own booth" on public.marketplace_orders;
create policy "Vendors view orders for own booth" on public.marketplace_orders
for select to authenticated using (
  vendor_id=(select auth.uid())
  and exists (select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active=true)
);
drop policy if exists "Vendors update status on own booth orders" on public.marketplace_orders;
create policy "Vendors update status on own booth orders" on public.marketplace_orders
for update to authenticated
using (
  vendor_id=(select auth.uid())
  and exists (select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active=true)
)
with check (vendor_id=(select auth.uid()));

revoke update on table public.marketplace_orders from authenticated;
grant update(status,updated_at) on table public.marketplace_orders to authenticated;
