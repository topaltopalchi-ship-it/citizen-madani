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

create or replace function public.set_marketplace_order_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p record;
begin
  if new.buyer_id is distinct from (select auth.uid()) then
    raise exception 'buyer_id must match the signed-in employee';
  end if;
  select vp.id, vp.vendor_id, vp.title, vp.price, vp.is_available
    into p
    from public.vendor_products vp
   where vp.id = new.product_id;
  if not found or not p.is_available then
    raise exception 'This product is no longer available';
  end if;
  if p.vendor_id is distinct from new.vendor_id then
    raise exception 'Order vendor does not match product vendor';
  end if;
  new.product_title := p.title;
  new.unit_price := p.price;
  new.total_price := case when p.price is null then null else p.price * new.quantity end;
  new.status := 'pending';
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists marketplace_order_snapshot_before_insert on public.marketplace_orders;
create trigger marketplace_order_snapshot_before_insert
before insert on public.marketplace_orders
for each row execute function public.set_marketplace_order_snapshot();
