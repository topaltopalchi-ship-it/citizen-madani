-- Allow any signed-in account (including vendor accounts) to place marketplace orders.
-- Keep buyer ownership and product/vendor availability checks enforced by RLS.
drop policy if exists "Employees place own marketplace orders" on public.marketplace_orders;
drop policy if exists "Authenticated users place own marketplace orders" on public.marketplace_orders;

create policy "Authenticated users place own marketplace orders"
on public.marketplace_orders
for insert
to authenticated
with check (
  buyer_id = (select auth.uid())
  and (select auth.uid()) is not null
  and exists (
    select 1
    from public.vendor_products vp
    where vp.id = product_id
      and vp.vendor_id = marketplace_orders.vendor_id
      and vp.is_available = true
  )
);

-- Update the trigger's error wording: buyers no longer need to be employees.
create or replace function public.set_marketplace_order_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p record;
begin
  if new.buyer_id is distinct from (select auth.uid()) then
    raise exception 'buyer_id must match the signed-in user';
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
