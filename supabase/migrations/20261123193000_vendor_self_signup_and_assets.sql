alter table public.vendor_profiles add column if not exists booth_number integer;
alter table public.vendor_profiles add column if not exists category text not null default '';
grant insert on public.vendor_account_reviews to authenticated;
drop policy if exists "Vendors submit own registration request" on public.vendor_account_reviews;
create policy "Vendors submit own registration request" on public.vendor_account_reviews
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and lower(email) = lower(coalesce((select auth.jwt()->>'email'), ''))
  and status = 'pending'
  and booth_number is null
  and category = ''
  and reviewed_at is null
  and reviewed_by is null
);
drop policy if exists "Vendors upload own booth assets" on storage.objects;
create policy "Vendors upload own booth assets" on storage.objects
for insert to authenticated
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Vendors update own booth assets" on storage.objects;
create policy "Vendors update own booth assets" on storage.objects
for update to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Vendors delete own booth assets" on storage.objects;
create policy "Vendors delete own booth assets" on storage.objects
for delete to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
