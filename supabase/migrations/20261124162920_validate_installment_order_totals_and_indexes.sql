create index if not exists marketplace_installments_order_id_idx on public.marketplace_installments(order_id);
create index if not exists marketplace_installment_payments_installment_id_idx on public.marketplace_installment_payments(installment_id);
create index if not exists marketplace_installment_payments_buyer_id_idx on public.marketplace_installment_payments(buyer_id);
create index if not exists marketplace_installment_payments_reviewed_by_idx on public.marketplace_installment_payments(reviewed_by);

create or replace function public.validate_marketplace_installment_order()
returns trigger language plpgsql set search_path=public as $$
declare product_plan public.vendor_products%rowtype;
begin
  select * into product_plan from public.vendor_products
   where id=new.product_id and vendor_id=new.vendor_id and is_available=true;
  if not found then raise exception 'Product is unavailable or does not belong to this vendor'; end if;
  if new.unit_price is distinct from product_plan.price then
    raise exception 'Unit price does not match the published product price';
  end if;
  if product_plan.price is null then
    if new.total_price is not null then raise exception 'A price-less product cannot have a calculated total'; end if;
  elsif new.total_price is distinct from (product_plan.price*new.quantity) then
    raise exception 'Order total does not match product price and quantity';
  end if;
  if new.payment_mode='cash' then
    if new.installment_count<>1 then raise exception 'Cash orders must have one payment'; end if;
    return new;
  end if;
  if product_plan.installment_enabled is not true then
    raise exception 'Installment purchase is not enabled for this product';
  end if;
  if new.total_price is null or new.total_price<=0 then
    raise exception 'Installment orders require a fixed positive price';
  end if;
  if new.installment_count<>product_plan.installment_count then
    raise exception 'Installment count does not match the vendor offer';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_marketplace_installment_order on public.marketplace_orders;
create trigger validate_marketplace_installment_order before insert on public.marketplace_orders
for each row execute function public.validate_marketplace_installment_order();
