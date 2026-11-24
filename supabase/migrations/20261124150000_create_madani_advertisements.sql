create table if not exists public.advertisements (
 id uuid primary key default gen_random_uuid(), advertiser_name text not null, title text not null,
 category text not null default 'سایر', description text not null default '', offer_text text not null default '',
 contact_phone text, address text, starts_at date, ends_at date, image_path text not null,
 is_active boolean not null default true, created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
alter table public.advertisements enable row level security;
grant select, insert, delete on public.advertisements to authenticated;
drop policy if exists "Active users can view advertisements" on public.advertisements;
create policy "Active users can view advertisements" on public.advertisements for select to authenticated using (
 exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('employee','admin','hospital_management','hospital_president','welfare_manager'))
);
drop policy if exists "Welfare managers can publish advertisements" on public.advertisements;
create policy "Welfare managers can publish advertisements" on public.advertisements for insert to authenticated with check (
 created_by=(select auth.uid()) and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('welfare_manager','admin'))
);
drop policy if exists "Welfare managers can delete advertisements" on public.advertisements;
create policy "Welfare managers can delete advertisements" on public.advertisements for delete to authenticated using (
 exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('welfare_manager','admin'))
);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('madani-advertisements','madani-advertisements',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Welfare managers upload advertisement images" on storage.objects;
create policy "Welfare managers upload advertisement images" on storage.objects for insert to authenticated with check (
 bucket_id='madani-advertisements' and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('welfare_manager','admin'))
);
drop policy if exists "Welfare managers delete advertisement images" on storage.objects;
create policy "Welfare managers delete advertisement images" on storage.objects for delete to authenticated using (
 bucket_id='madani-advertisements' and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('welfare_manager','admin'))
);