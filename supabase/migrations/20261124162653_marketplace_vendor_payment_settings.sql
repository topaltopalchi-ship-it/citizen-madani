-- Keep any legacy card columns intact; payment settings live in a dedicated table.
create table if not exists public.vendor_payment_settings (
 vendor_id uuid primary key references public.vendor_profiles(user_id) on delete cascade,
 bank_card_number text not null default '',
 bank_card_holder text not null default '',
 updated_at timestamptz not null default now(),
 constraint vendor_payment_card_number_check check (bank_card_number='' or bank_card_number ~ '^[0-9۰-۹]{16}$')
);
alter table public.vendor_payment_settings enable row level security;
grant select, insert, update on public.vendor_payment_settings to authenticated;
drop policy if exists "Vendors manage own payment settings" on public.vendor_payment_settings;
create policy "Vendors manage own payment settings" on public.vendor_payment_settings for all to authenticated
using (vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active=true))
with check (vendor_id=(select auth.uid()) and exists(select 1 from public.employee_profiles ep where ep.id=(select auth.uid()) and ep.role='vendor' and ep.is_active=true));
drop policy if exists "Buyers view card details for own installment orders" on public.vendor_payment_settings;
create policy "Buyers view card details for own installment orders" on public.vendor_payment_settings for select to authenticated
using (exists(select 1 from public.marketplace_orders o where o.vendor_id=vendor_payment_settings.vendor_id and o.buyer_id=(select auth.uid()) and o.payment_mode='installment'));

grant delete on public.marketplace_installment_payments to authenticated;
create policy "Buyers delete failed receipt uploads" on public.marketplace_installment_payments for delete to authenticated
using (buyer_id=(select auth.uid()) and status='pending');
