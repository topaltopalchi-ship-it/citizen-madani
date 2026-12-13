-- Education center foundation: courses, sessions, materials, enrollment and attendance.
-- This migration is committed for review; it is not applied to production by this change.

alter table public.employee_profiles drop constraint if exists employee_profiles_role_check;
alter table public.employee_profiles add constraint employee_profiles_role_check
  check (role = any (array['employee','admin','hospital_management','hospital_president','welfare_manager','vendor','education_manager']::text[]));

alter table public.role_email_access drop constraint if exists role_email_access_role_check;
alter table public.role_email_access add constraint role_email_access_role_check
  check (role = any (array['vendor','welfare_manager','hospital_management','hospital_president','education_manager']::text[]));

create unique index if not exists role_email_access_one_active_education_manager
  on public.role_email_access ((role))
  where role = 'education_manager' and is_active = true;

create table if not exists public.education_courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 180),
  description text not null default '',
  audience text not null check (audience in ('physicians','non_physicians','all')),
  category text not null default 'عمومی',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.education_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.education_courses(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 3 and 180),
  starts_at timestamptz not null,
  ends_at timestamptz,
  meeting_url text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','cancelled')),
  recording_enabled boolean not null default true,
  recording_url text not null default '',
  capacity integer check (capacity is null or capacity > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create table if not exists public.education_materials (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.education_courses(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 2 and 180),
  material_type text not null check (material_type in ('video','document','link')),
  resource_url text not null,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.education_enrollments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.education_sessions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'enrolled' check (status in ('enrolled','cancelled')),
  created_at timestamptz not null default now(),
  unique(session_id,user_id)
);

create table if not exists public.education_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.education_sessions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  unique(session_id,user_id)
);

create index if not exists education_courses_audience_status_idx on public.education_courses(audience,status);
create index if not exists education_sessions_starts_at_idx on public.education_sessions(starts_at);
create index if not exists education_materials_course_idx on public.education_materials(course_id,created_at desc);
create index if not exists education_enrollments_user_idx on public.education_enrollments(user_id,created_at desc);
create index if not exists education_attendance_session_idx on public.education_attendance(session_id);

alter table public.education_courses enable row level security;
alter table public.education_sessions enable row level security;
alter table public.education_materials enable row level security;
alter table public.education_enrollments enable row level security;
alter table public.education_attendance enable row level security;

grant select,insert,update on public.education_courses to authenticated;
revoke delete on public.education_courses from authenticated;
grant select,insert,update on public.education_sessions to authenticated;
revoke delete on public.education_sessions from authenticated;
grant select,insert,update on public.education_materials to authenticated;
revoke delete on public.education_materials from authenticated;
grant select,insert,update on public.education_enrollments to authenticated;
revoke delete on public.education_enrollments from authenticated;
grant select,insert,update on public.education_attendance to authenticated;
revoke delete on public.education_attendance from authenticated;

drop policy if exists "Education managers manage courses" on public.education_courses;
create policy "Education managers manage courses" on public.education_courses for all to authenticated
using (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')))
with check (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));
drop policy if exists "Users read published courses for their audience" on public.education_courses;
create policy "Users read published courses for their audience" on public.education_courses for select to authenticated
using (status='published' and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true));

drop policy if exists "Education managers manage sessions" on public.education_sessions;
create policy "Education managers manage sessions" on public.education_sessions for all to authenticated
using (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')))
with check (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));
drop policy if exists "Users read sessions of published courses" on public.education_sessions;
create policy "Users read sessions of published courses" on public.education_sessions for select to authenticated
using (exists(select 1 from public.education_courses c where c.id=course_id and c.status='published') and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true));

drop policy if exists "Education managers manage materials" on public.education_materials;
create policy "Education managers manage materials" on public.education_materials for all to authenticated
using (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')))
with check (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));
drop policy if exists "Users read published materials" on public.education_materials;
create policy "Users read published materials" on public.education_materials for select to authenticated
using (is_published=true and exists(select 1 from public.education_courses c where c.id=course_id and c.status='published'));

drop policy if exists "Users manage own enrollments" on public.education_enrollments;
create policy "Users manage own enrollments" on public.education_enrollments for all to authenticated
using (user_id=(select auth.uid()) or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')))
with check ((user_id=(select auth.uid()) and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true)) or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));

drop policy if exists "Users read own attendance and managers manage attendance" on public.education_attendance;
create policy "Users read own attendance and managers manage attendance" on public.education_attendance for select to authenticated
using (user_id=(select auth.uid()) or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));
drop policy if exists "Managers record attendance" on public.education_attendance;
create policy "Managers record attendance" on public.education_attendance for all to authenticated
using (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')))
with check (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','education_manager')));
