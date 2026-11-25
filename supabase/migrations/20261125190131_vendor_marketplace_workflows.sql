-- Matches migration 20261125190131_vendor_marketplace_workflows applied to project.
create table if not exists public.vendor_account_reviews(
 user_id uuid primary key references auth.users(id) on delete cascade,email text not null,
 status text not null default 'pending' check(status in('pending','approved')),
 booth_number integer,category text not null default '',created_at timestamptz not null default now(),
 reviewed_at timestamptz,reviewed_by uuid references auth.users(id)
);
alter table public.vendor_account_reviews enable row level security;
grant select,insert on public.vendor_account_reviews to authenticated;
grant select,insert,update on public.vendor_account_reviews to service_role;
drop policy if exists "Vendors read own account review" on public.vendor_account_reviews;
create policy "Vendors read own account review" on public.vendor_account_reviews for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists "Admins read vendor account reviews" on public.vendor_account_reviews;
create policy "Admins read vendor account reviews" on public.vendor_account_reviews for select to authenticated using(public.is_citizen_madani_admin());
drop policy if exists "Vendors submit own registration request" on public.vendor_account_reviews;
create policy "Vendors submit own registration request" on public.vendor_account_reviews for insert to authenticated
with check(user_id=(select auth.uid()) and lower(email)=lower(coalesce((select auth.jwt()->>'email'),'')) and status='pending' and booth_number is null and category='' and reviewed_at is null and reviewed_by is null);
create or replace function public.handle_vendor_signup_review() returns trigger language plpgsql security definer set search_path=''
as $$ begin
 if coalesce(new.raw_user_meta_data->>'account_type','')='vendor' then
  if exists(select 1 from public.employee_profiles ep where ep.id=new.id and ep.role='admin') then raise exception 'مدیر اصلی نمی‌تواند به حساب غرفه‌دار تبدیل شود'; end if;
  update public.employee_profiles set role='vendor',is_active=false where id=new.id;
  insert into public.vendor_account_reviews(user_id,email,status) values(new.id,lower(new.email),'pending') on conflict(user_id) do nothing;
 end if; return new; end $$;
revoke all on function public.handle_vendor_signup_review() from public,anon,authenticated;
drop trigger if exists on_auth_vendor_signup_review on auth.users;
create trigger on_auth_vendor_signup_review after insert on auth.users for each row execute function public.handle_vendor_signup_review();
drop policy if exists "Employees place own marketplace orders" on public.marketplace_orders;
create policy "Employees place own marketplace orders" on public.marketplace_orders for insert to authenticated
with check(buyer_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='employee' and ep.is_active) and exists(select 1 from public.vendor_products vp where vp.id=product_id and vp.vendor_id=marketplace_orders.vendor_id and vp.is_available));
drop policy if exists "Buyers view own marketplace orders" on public.marketplace_orders;
create policy "Buyers view own marketplace orders" on public.marketplace_orders for select to authenticated using(buyer_id=(select auth.uid()));
drop policy if exists "Vendors view orders for own booth" on public.marketplace_orders;
create policy "Vendors view orders for own booth" on public.marketplace_orders for select to authenticated
using(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active));
drop policy if exists "Vendors update status on own booth orders" on public.marketplace_orders;
create policy "Vendors update status on own booth orders" on public.marketplace_orders for update to authenticated
using(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active))
with check(vendor_id=(select auth.uid()));
revoke update on public.marketplace_orders from authenticated;
grant update(status,updated_at) on public.marketplace_orders to authenticated;
alter table public.vendor_products add column if not exists installment_enabled boolean not null default false,add column if not exists installment_count integer not null default 3,add column if not exists installment_down_payment_percent integer not null default 0,add column if not exists installment_interval_days integer not null default 30;
alter table public.vendor_products drop constraint if exists vendor_products_installment_count_check,add constraint vendor_products_installment_count_check check(installment_count between 2 and 24),drop constraint if exists vendor_products_installment_down_payment_check,add constraint vendor_products_installment_down_payment_check check(installment_down_payment_percent between 0 and 99),drop constraint if exists vendor_products_installment_interval_check,add constraint vendor_products_installment_interval_check check(installment_interval_days between 1 and 365);
alter table public.marketplace_orders add column if not exists payment_mode text not null default 'cash',add column if not exists installment_count integer not null default 1,add column if not exists installment_down_payment_percent integer not null default 0,add column if not exists installment_interval_days integer not null default 30;
alter table public.marketplace_orders drop constraint if exists marketplace_orders_payment_mode_check,add constraint marketplace_orders_payment_mode_check check(payment_mode in('cash','installment')),drop constraint if exists marketplace_orders_installment_count_check,add constraint marketplace_orders_installment_count_check check(installment_count between 1 and 24),drop constraint if exists marketplace_orders_installment_down_payment_check,add constraint marketplace_orders_installment_down_payment_check check(installment_down_payment_percent between 0 and 100),drop constraint if exists marketplace_orders_installment_interval_check,add constraint marketplace_orders_installment_interval_check check(installment_interval_days between 1 and 365);
create table if not exists public.marketplace_installments(id uuid primary key default gen_random_uuid(),order_id uuid not null references public.marketplace_orders(id) on delete cascade,installment_number integer not null check(installment_number between 1 and 24),amount numeric(14,2) not null check(amount>=0),due_date date not null,status text not null default 'unpaid' check(status in('unpaid','awaiting_review','paid','rejected')),created_at timestamptz not null default now(),unique(order_id,installment_number));
create table if not exists public.marketplace_installment_payments(id uuid primary key default gen_random_uuid(),installment_id uuid not null references public.marketplace_installments(id) on delete cascade,buyer_id uuid not null references auth.users(id) on delete cascade,receipt_path text not null,transfer_reference text not null default '',status text not null default 'pending' check(status in('pending','approved','rejected')),vendor_note text not null default '',created_at timestamptz not null default now(),reviewed_at timestamptz,reviewed_by uuid references auth.users(id));
alter table public.marketplace_installments enable row level security; alter table public.marketplace_installment_payments enable row level security;
grant select,insert,update on public.marketplace_installments to authenticated; grant select,insert,update,delete on public.marketplace_installment_payments to authenticated;
drop policy if exists "Buyers view own installments" on public.marketplace_installments;
create policy "Buyers view own installments" on public.marketplace_installments for select to authenticated using(exists(select 1 from public.marketplace_orders o where o.id=order_id and o.buyer_id=(select auth.uid())));
drop policy if exists "Vendors view own order installments" on public.marketplace_installments;
create policy "Vendors view own order installments" on public.marketplace_installments for select to authenticated using(exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers create installments for own order" on public.marketplace_installments;
create policy "Buyers create installments for own order" on public.marketplace_installments for insert to authenticated with check(exists(select 1 from public.marketplace_orders o where o.id=order_id and o.buyer_id=(select auth.uid()) and o.payment_mode='installment' and o.installment_count>=installment_number));
drop policy if exists "Vendors update own order installments" on public.marketplace_installments;
create policy "Vendors update own order installments" on public.marketplace_installments for update to authenticated using(exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid()))) with check(exists(select 1 from public.marketplace_orders o where o.id=order_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers view own installment payments" on public.marketplace_installment_payments;
create policy "Buyers view own installment payments" on public.marketplace_installment_payments for select to authenticated using(buyer_id=(select auth.uid()));
drop policy if exists "Vendors view own installment payments" on public.marketplace_installment_payments;
create policy "Vendors view own installment payments" on public.marketplace_installment_payments for select to authenticated using(exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers submit own installment receipts" on public.marketplace_installment_payments;
create policy "Buyers submit own installment receipts" on public.marketplace_installment_payments for insert to authenticated with check(buyer_id=(select auth.uid()) and exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.buyer_id=(select auth.uid()) and i.status in('unpaid','rejected')));
drop policy if exists "Vendors review own installment payments" on public.marketplace_installment_payments;
create policy "Vendors review own installment payments" on public.marketplace_installment_payments for update to authenticated using(exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid()))) with check(exists(select 1 from public.marketplace_installments i join public.marketplace_orders o on o.id=i.order_id where i.id=installment_id and o.vendor_id=(select auth.uid())));
drop policy if exists "Buyers delete failed receipt uploads" on public.marketplace_installment_payments;
create policy "Buyers delete failed receipt uploads" on public.marketplace_installment_payments for delete to authenticated using(buyer_id=(select auth.uid()) and status='pending');
create index if not exists marketplace_installments_order_id_idx on public.marketplace_installments(order_id);
create index if not exists marketplace_installment_payments_installment_id_idx on public.marketplace_installment_payments(installment_id);
create index if not exists marketplace_installment_payments_buyer_id_idx on public.marketplace_installment_payments(buyer_id);
create index if not exists marketplace_installment_payments_reviewed_by_idx on public.marketplace_installment_payments(reviewed_by);
create unique index if not exists one_pending_payment_per_installment on public.marketplace_installment_payments(installment_id) where status='pending';
create table if not exists public.vendor_payment_settings(vendor_id uuid primary key references public.vendor_profiles(user_id) on delete cascade,bank_card_number text not null default '',bank_card_holder text not null default '',updated_at timestamptz not null default now(),constraint vendor_payment_card_number_check check(bank_card_number='' or bank_card_number ~ '^[0-9۰-۹]{16}$'));
alter table public.vendor_payment_settings enable row level security; grant select,insert,update on public.vendor_payment_settings to authenticated;
drop policy if exists "Vendors manage own payment settings" on public.vendor_payment_settings;
create policy "Vendors manage own payment settings" on public.vendor_payment_settings for all to authenticated using(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active)) with check(vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active));
drop policy if exists "Buyers view card details for own installment orders" on public.vendor_payment_settings;
create policy "Buyers view card details for own installment orders" on public.vendor_payment_settings for select to authenticated using(exists(select 1 from public.marketplace_orders o where o.vendor_id=vendor_payment_settings.vendor_id and o.buyer_id=(select auth.uid()) and o.payment_mode='installment'));
create or replace function public.set_marketplace_order_snapshot() returns trigger language plpgsql set search_path=''
as $$ declare p record; begin
 if new.buyer_id is distinct from(select auth.uid()) then raise exception 'buyer_id must match the signed-in employee'; end if;
 select vp.id,vp.vendor_id,vp.title,vp.price,vp.is_available into p from public.vendor_products vp where vp.id=new.product_id;
 if not found or not p.is_available then raise exception 'This product is no longer available'; end if;
 if p.vendor_id is distinct from new.vendor_id then raise exception 'Order vendor does not match product vendor'; end if;
 new.product_title:=p.title;new.unit_price:=p.price;new.total_price:=case when p.price is null then null else p.price*new.quantity end;new.status:='pending';new.updated_at:=now();return new;
end $$;
drop trigger if exists marketplace_order_snapshot_before_insert on public.marketplace_orders;
create trigger marketplace_order_snapshot_before_insert before insert on public.marketplace_orders for each row execute function public.set_marketplace_order_snapshot();
create or replace function public.validate_marketplace_installment_order() returns trigger language plpgsql set search_path=public as $$
declare product_plan public.vendor_products%rowtype; begin
 select * into product_plan from public.vendor_products where id=new.product_id and vendor_id=new.vendor_id and is_available=true;
 if not found then raise exception 'Product is unavailable or does not belong to this vendor'; end if;
 if new.unit_price is distinct from product_plan.price then raise exception 'Unit price does not match the published product price'; end if;
 if product_plan.price is null then if new.total_price is not null then raise exception 'A price-less product cannot have a calculated total'; end if;
 elsif new.total_price is distinct from(product_plan.price*new.quantity) then raise exception 'Order total does not match product price and quantity'; end if;
 if new.payment_mode='cash' then if new.installment_count<>1 then raise exception 'Cash orders must have one payment'; end if;return new;end if;
 if product_plan.installment_enabled is not true then raise exception 'Installment purchase is not enabled for this product'; end if;
 if new.total_price is null or new.total_price<=0 then raise exception 'Installment orders require a fixed positive price'; end if;
 if new.installment_count<>product_plan.installment_count or new.installment_down_payment_percent<>product_plan.installment_down_payment_percent or new.installment_interval_days<>product_plan.installment_interval_days then raise exception 'Installment terms do not match the vendor offer';end if;return new;
end $$;
drop trigger if exists validate_marketplace_installment_order on public.marketplace_orders;
create trigger validate_marketplace_installment_order before insert on public.marketplace_orders for each row execute function public.validate_marketplace_installment_order();
create or replace function public.validate_marketplace_installment_row() returns trigger language plpgsql set search_path=public as $$
declare ord public.marketplace_orders%rowtype;total_count integer;percent_down integer;expected_amount numeric(14,2);base_amount numeric(14,2);remainder_count integer;expected_due date;
begin
 select * into ord from public.marketplace_orders where id=new.order_id;
 if not found or ord.payment_mode<>'installment' then raise exception 'Installment order not found';end if;
 total_count:=ord.installment_count;percent_down:=coalesce(ord.installment_down_payment_percent,0);remainder_count:=case when percent_down>0 then total_count-1 else total_count end;
 if new.installment_number>total_count then raise exception 'Invalid installment number';end if;
 if percent_down>0 and new.installment_number=1 then expected_amount:=round(ord.total_price*percent_down/100.0,2);
 else base_amount:=round((ord.total_price-case when percent_down>0 then round(ord.total_price*percent_down/100.0,2) else 0 end)/remainder_count,2);
 if new.installment_number=total_count then expected_amount:=ord.total_price-(case when percent_down>0 then round(ord.total_price*percent_down/100.0,2) else 0 end)-base_amount*(remainder_count-1);else expected_amount:=base_amount;end if;end if;
 expected_due:=ord.created_at::date+((new.installment_number-1)*ord.installment_interval_days);
 if new.amount<>expected_amount or new.due_date<>expected_due then raise exception 'Installment amount or due date does not match the published plan';end if;return new;
end $$;
drop trigger if exists validate_marketplace_installment_row on public.marketplace_installments;
create trigger validate_marketplace_installment_row before insert on public.marketplace_installments for each row execute function public.validate_marketplace_installment_row();
revoke update on public.marketplace_installment_payments from authenticated;grant update(status,vendor_note,reviewed_at,reviewed_by) on public.marketplace_installment_payments to authenticated;
revoke update on public.marketplace_installments from authenticated;grant update(status) on public.marketplace_installments to authenticated;
drop policy if exists "Buyers upload own marketplace payment receipts" on storage.objects;
create policy "Buyers upload own marketplace payment receipts" on storage.objects for insert to authenticated with check(bucket_id='marketplace-payment-receipts' and exists(select 1 from public.marketplace_installment_payments p where p.id::text=(storage.foldername(name))[1] and p.buyer_id=(select auth.uid())));
drop policy if exists "Buyers and vendors read marketplace payment receipts" on storage.objects;
create policy "Buyers and vendors read marketplace payment receipts" on storage.objects for select to authenticated using(bucket_id='marketplace-payment-receipts' and exists(select 1 from public.marketplace_installment_payments p join public.marketplace_installments i on i.id=p.installment_id join public.marketplace_orders o on o.id=i.order_id where p.id::text=(storage.foldername(name))[1] and (p.buyer_id=(select auth.uid()) or o.vendor_id=(select auth.uid()))));
