create table if not exists public.vendor_account_reviews (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending','approved')),
  booth_number integer,
  category text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
alter table public.vendor_account_reviews enable row level security;
grant select on public.vendor_account_reviews to authenticated;
drop policy if exists "Vendors read own account review" on public.vendor_account_reviews;
create policy "Vendors read own account review" on public.vendor_account_reviews
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Admins read vendor account reviews" on public.vendor_account_reviews;
create policy "Admins read vendor account reviews" on public.vendor_account_reviews
for select to authenticated using (public.is_citizen_madani_admin());
