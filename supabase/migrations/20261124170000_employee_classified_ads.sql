create table if not exists public.employee_classified_ads (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employee_profiles(id) on delete cascade,
  seller_name text not null,
  title text not null check (char_length(title) between 3 and 100),
  category text not null,
  description text not null check (char_length(description) between 5 and 2000),
  price numeric(14,2),
  contact_phone text,
  status text not null default 'published' check (status in ('published','hidden')),
  created_at timestamptz not null default now()
);
alter table public.employee_classified_ads enable row level security;
grant select, insert, update, delete on public.employee_classified_ads to authenticated;
drop policy if exists "Active colleagues can view published classified ads" on public.employee_classified_ads;
create policy "Active colleagues can view published classified ads"
on public.employee_classified_ads for select to authenticated
using (status = 'published' and exists (select 1 from public.employee_profiles p where p.id = (select auth.uid()) and p.is_active = true));
drop policy if exists "Active colleagues can publish own classified ads" on public.employee_classified_ads;
create policy "Active colleagues can publish own classified ads"
on public.employee_classified_ads for insert to authenticated
with check (employee_id = (select auth.uid()) and status = 'published' and exists (select 1 from public.employee_profiles p where p.id = (select auth.uid()) and p.is_active = true));
drop policy if exists "Owners can manage own classified ads" on public.employee_classified_ads;
create policy "Owners can manage own classified ads"
on public.employee_classified_ads for update to authenticated
using (employee_id = (select auth.uid())) with check (employee_id = (select auth.uid()));
drop policy if exists "Owners can delete own classified ads" on public.employee_classified_ads;
create policy "Owners can delete own classified ads"
on public.employee_classified_ads for delete to authenticated
using (employee_id = (select auth.uid()));
