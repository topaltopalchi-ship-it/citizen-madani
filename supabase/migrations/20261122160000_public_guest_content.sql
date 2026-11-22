-- Public, read-only employee landing content for guest access.
-- Personal records, profiles, messages, shifts, requests, reports and admin data
-- remain authenticated and protected by their existing RLS policies.

-- Announcements: guests may read published items only.
revoke all privileges on table public.announcements from anon;
grant select (id, title, body, priority, is_published, created_at, published_at)
  on public.announcements to anon;

drop policy if exists "Guests read published announcements" on public.announcements;
create policy "Guests read published announcements"
  on public.announcements for select to anon
  using (is_published = true);

-- Welfare agreements: expose only published offers within their validity dates.
-- Do not expose ownership or internal maintenance metadata to anonymous visitors.
revoke all privileges on table public.welfare_partners from anon;
grant select (
  id, name, category, benefit_type, description, discount_percent,
  installment_terms, offer_details, address, city, phone, website_url,
  usage_instructions, starts_at, ends_at, status, published_at, created_at
) on public.welfare_partners to anon;

drop policy if exists "Guests read current welfare offers" on public.welfare_partners;
create policy "Guests read current welfare offers"
  on public.welfare_partners for select to anon
  using (
    status = 'published'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

-- Public promotions: expose text and public image URL only, never private storage paths
-- or draft/archived items.
revoke all privileges on table public.staff_promotions from anon;
grant select (
  id, title, body, image_url, destination_url, starts_at, ends_at,
  status, published_at, created_at, updated_at
) on public.staff_promotions to anon;

drop policy if exists "Guests read current staff promotions" on public.staff_promotions;
create policy "Guests read current staff promotions"
  on public.staff_promotions for select to anon
  using (
    status = 'published'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

comment on policy "Guests read published announcements" on public.announcements is
  'Anonymous users can read published announcements only; no write access.';
comment on policy "Guests read current welfare offers" on public.welfare_partners is
  'Anonymous users can read published and currently valid welfare offers only.';
comment on policy "Guests read current staff promotions" on public.staff_promotions is
  'Anonymous users can read published and currently valid promotions only.';
