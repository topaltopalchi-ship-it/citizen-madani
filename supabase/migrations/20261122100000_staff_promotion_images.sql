-- Private promotional images: only authorized managers upload/manage them;
-- active employees can read images only while the matching promotion is published and current.
alter table public.staff_promotions
  add column if not exists image_path text;

alter table public.staff_promotions
  drop constraint if exists staff_promotions_image_path_check;

alter table public.staff_promotions
  add constraint staff_promotions_image_path_check
  check (image_path is null or (char_length(image_path) between 3 and 512 and image_path !~* '^https?://'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'staff-promotion-images',
  'staff-promotion-images',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Managers upload staff promotion images" on storage.objects;
create policy "Managers upload staff promotion images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'staff-promotion-images'
    and public.is_citizen_madani_admin()
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Employees and managers read visible promotion images" on storage.objects;
create policy "Employees and managers read visible promotion images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'staff-promotion-images'
    and (
      public.is_citizen_madani_admin()
      or (
        public.is_citizen_madani_active_employee()
        and exists (
          select 1
          from public.staff_promotions p
          where p.image_path = storage.objects.name
            and p.status = 'published'
            and (p.starts_at is null or p.starts_at <= now())
            and (p.ends_at is null or p.ends_at > now())
        )
      )
    )
  );

drop policy if exists "Managers delete staff promotion images" on storage.objects;
create policy "Managers delete staff promotion images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'staff-promotion-images'
    and public.is_citizen_madani_admin()
  );

comment on column public.staff_promotions.image_path is
  'Private Storage object path for the promotional image; public URLs are not stored.';
