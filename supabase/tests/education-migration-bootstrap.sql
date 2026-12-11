-- Disposable PostgreSQL harness for education migrations.
-- This is a minimal Supabase-compatible schema scaffold; never run against production.
create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create schema if not exists storage;

create table auth.users (
  id uuid primary key,
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

create table public.employee_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'employee',
  is_active boolean not null default false,
  constraint employee_profiles_role_check check (role in ('employee','admin','hospital_management','hospital_president','welfare_manager','vendor'))
);

create table public.role_email_access (
  email text primary key,
  role text not null,
  is_active boolean not null default true,
  booth_number integer,
  category text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_email_access_role_check check (role in ('vendor','welfare_manager','hospital_management','hospital_president'))
);

create or replace function public.is_citizen_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='admin' and p.is_active=true) $$;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null
);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, service_role;
grant select on storage.objects to authenticated, service_role;
grant select, insert, update, delete on public.employee_profiles to authenticated, service_role;
grant select, insert, update, delete on public.role_email_access to authenticated, service_role;
