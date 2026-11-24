create or replace function public.validate_marketplace_installment_row()
returns trigger language plpgsql set search_path=public as $$
declare
  ord public.marketplace_orders%rowtype;
  plan public.vendor_products%rowtype;
  total_count integer;
  percent_down integer;
  expected_amount numeric(14,2);
  base_amount numeric(14,2);
  remainder_count integer;
  expected_due date;
begin
  select * into ord from public.marketplace_orders where id=new.order_id;
  if not found or ord.payment_mode<>'installment' then raise exception 'Installment order not found'; end if;
  select * into plan from public.vendor_products where id=ord.product_id;
  total_count:=ord.installment_count;
  percent_down:=coalesce(plan.installment_down_payment_percent,0);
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
  expected_due:=(ord.created_at::date)+((new.installment_number-1)*coalesce(plan.installment_interval_days,30));
  if new.amount<>expected_amount or new.due_date<>expected_due then
    raise exception 'Installment amount or due date does not match the published plan';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_marketplace_installment_row on public.marketplace_installments;
create trigger validate_marketplace_installment_row before insert on public.marketplace_installments
for each row execute function public.validate_marketplace_installment_row();

revoke update on public.marketplace_installment_payments from authenticated;
grant update(status,vendor_note,reviewed_at,reviewed_by) on public.marketplace_installment_payments to authenticated;
revoke update on public.marketplace_installments from authenticated;
grant update(status) on public.marketplace_installments to authenticated;
create unique index if not exists one_pending_payment_per_installment
on public.marketplace_installment_payments(installment_id) where status='pending';
