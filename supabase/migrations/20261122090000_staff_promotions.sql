create table if not exists public.staff_promotions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.employee_profiles(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  image_url text,
  destination_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_promotions_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint staff_promotions_image_url_check check (image_url is null or (char_length(image_url) <= 2048 and image_url ~* '^https?://')),
  constraint staff_promotions_destination_url_check check (destination_url is null or (char_length(destination_url) <= 2048 and destination_url ~* '^https?://'))
);

create index if not exists staff_promotions_publication_idx
  on public.staff_promotions (status, starts_at, ends_at, created_at desc);

alter table public.staff_promotions enable row level security;

drop policy if exists "Active employees read current promotions" on public.staff_promotions;
create policy "Active employees read current promotions"
  on public.staff_promotions for select to authenticated
  using (
    public.is_citizen_madani_active_employee()
    and status = 'published'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

drop policy if exists "Admins manage staff promotions" on public.staff_promotions;
drop policy if exists "Admins read all staff promotions" on public.staff_promotions;
drop policy if exists "Admins create staff promotions" on public.staff_promotions;
drop policy if exists "Admins update staff promotions" on public.staff_promotions;

create policy "Admins read all staff promotions"
  on public.staff_promotions for select to authenticated
  using (public.is_citizen_madani_admin());

create policy "Admins create staff promotions"
  on public.staff_promotions for insert to authenticated
  with check (
    public.is_citizen_madani_admin()
    and created_by = (select auth.uid())
  );

create policy "Admins update staff promotions"
  on public.staff_promotions for update to authenticated
  using (public.is_citizen_madani_admin())
  with check (public.is_citizen_madani_admin());

grant select, insert, update on public.staff_promotions to authenticated;
revoke all on public.staff_promotions from anon;

comment on table public.staff_promotions is
  'Promotional cards shown to active hospital employees only while published and within the configured schedule.';