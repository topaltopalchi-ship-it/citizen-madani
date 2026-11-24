alter table public.vendor_products
  drop constraint if exists vendor_products_installment_down_payment_check,
  add constraint vendor_products_installment_down_payment_check check (installment_down_payment_percent between 0 and 99);
alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_installment_down_payment_check,
  add constraint marketplace_orders_installment_down_payment_check check (installment_down_payment_percent between 0 and 99);

alter table public.marketplace_orders
  add column if not exists installment_down_payment_percent integer not null default 0,
  add column if not exists installment_interval_days integer not null default 30;
alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_installment_down_payment_check,
  add constraint marketplace_orders_installment_down_payment_check check (installment_down_payment_percent between 0 and 100),
  drop constraint if exists marketplace_orders_installment_interval_check,
  add constraint marketplace_orders_installment_interval_check check (installment_interval_days between 1 and 365);

create or replace function public.validate_marketplace_installment_row()
returns trigger language plpgsql set search_path=public as $$
declare
  ord public.marketplace_orders%rowtype;
  total_count integer;
  percent_down integer;
  expected_amount numeric(14,2);
  base_amount numeric(14,2);
  remainder_count integer;
  expected_due date;
begin
  select * into ord from public.marketplace_orders where id=new.order_id;
  if not found or ord.payment_mode<>'installment' then raise exception 'Installment order not found'; end if;
  total_count:=ord.installment_count;
  percent_down:=coalesce(ord.installment_down_payment_percent,0);
  remainder_count:=case when percent_down>0 then total_count-1 else total_count end;
  if new.installment_number>total_count then raise exception 'Invalid installment number'; end if;
  if percent_down>0 and new.installment_number=1 then
    expected_amount:=round(ord.total_price*percent_down/100.0,2);
  else
    base_amount:=round((ord.total_price-case when percent_down>0 then round(ord.total_price*percent_down/100.0,2) else 0 end)/remainder_count,2);
    if new.installment_number=total_count then
      expected_amount:=ord.total_price-(case when percent_down>0 then round(ord.total_price*percent_down/100.0,2) else 0 end)-base_amount*(remainder_count-1);
    else expected_amount:=base_amount;
    end if;
  end if;
  expected_due:=(ord.created_at::date)+((new.installment_number-1)*ord.installment_interval_days);
  if new.amount<>expected_amount or new.due_date<>expected_due then
    raise exception 'Installment amount or due date does not match the published plan';
  end if;
  return new;
end;
$$;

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
  if new.installment_count<>product_plan.installment_count
     or new.installment_down_payment_percent<>product_plan.installment_down_payment_percent
     or new.installment_interval_days<>product_plan.installment_interval_days then
    raise exception 'Installment terms do not match the vendor offer';
  end if;
  return new;
end;
$$;
