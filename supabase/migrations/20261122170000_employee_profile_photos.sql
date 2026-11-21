-- Private employee profile photos. Registration uploads only to the authenticated user's own folder.
alter table public.employee_profiles
  add column if not exists avatar_path text;

alter table public.employee_profiles
  drop constraint if exists employee_profiles_avatar_path_check;

alter table public.employee_profiles
  add constraint employee_profiles_avatar_path_check
  check (
    avatar_path is null
    or (
      char_length(avatar_path) between 3 and 512
      and avatar_path !~* '^https?://'
      and avatar_path like id::text || '/%'
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-profile-photos',
  'employee-profile-photos',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Employees upload own profile photo" on storage.objects;
create policy "Employees upload own profile photo"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'employee-profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Employees update own profile photo" on storage.objects;
create policy "Employees update own profile photo"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'employee-profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'employee-profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Employees and managers read profile photos" on storage.objects;
create policy "Employees and managers read profile photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'employee-profile-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_citizen_madani_admin()
      or (
        public.is_citizen_madani_active_employee()
        and exists (
          select 1
          from public.employee_profiles p
          where p.id::text = (storage.foldername(name))[1]
            and p.is_active = true
            and p.avatar_path = storage.objects.name
        )
      )
    )
  );

drop policy if exists "Employees delete own profile photo" on storage.objects;
create policy "Employees delete own profile photo"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'employee-profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

grant select on public.employee_profiles to authenticated;
comment on column public.employee_profiles.avatar_path is
  'Private Supabase Storage path for the employee profile photo; never a public URL.';
