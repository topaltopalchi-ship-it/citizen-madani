create table if not exists public.clinical_learning_reports (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  report_type text not null check (report_type in ('medical_error','nursing_error','medication_error','process_error','near_miss','successful_experience','prevention_suggestion')),
  title text not null check (char_length(trim(title)) between 5 and 160),
  incident_description text not null check (char_length(trim(incident_description)) between 10 and 10000),
  contributing_factors text,
  corrective_action text not null check (char_length(trim(corrective_action)) between 5 and 10000),
  learning_points text,
  department text,
  is_anonymous boolean not null default true,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists clinical_learning_reports_status_created_idx on public.clinical_learning_reports(status, created_at desc);
create index if not exists clinical_learning_reports_author_created_idx on public.clinical_learning_reports(author_id, created_at desc);
alter table public.clinical_learning_reports enable row level security;
drop policy if exists "Authenticated can submit clinical learning reports" on public.clinical_learning_reports;
create policy "Authenticated can submit clinical learning reports" on public.clinical_learning_reports for insert to authenticated with check (author_id = (select auth.uid()));
drop policy if exists "Authors can read own clinical reports" on public.clinical_learning_reports;
create policy "Authors can read own clinical reports" on public.clinical_learning_reports for select to authenticated using (author_id = (select auth.uid()));
drop policy if exists "Published clinical reports are readable" on public.clinical_learning_reports;
create policy "Published clinical reports are readable" on public.clinical_learning_reports for select to authenticated using (status = 'published');
drop policy if exists "Clinical report reviewers can read all reports" on public.clinical_learning_reports;
create policy "Clinical report reviewers can read all reports" on public.clinical_learning_reports for select to authenticated using (exists (select 1 from public.employee_profiles p where p.id = (select auth.uid()) and p.is_active = true and p.role in ('admin','hospital_management','hospital_president')));
drop policy if exists "Clinical report reviewers can update reports" on public.clinical_learning_reports;
create policy "Clinical report reviewers can update reports" on public.clinical_learning_reports for update to authenticated using (exists (select 1 from public.employee_profiles p where p.id = (select auth.uid()) and p.is_active = true and p.role in ('admin','hospital_management','hospital_president'))) with check (exists (select 1 from public.employee_profiles p where p.id = (select auth.uid()) and p.is_active = true and p.role in ('admin','hospital_management','hospital_president')));
grant select, insert, update on public.clinical_learning_reports to authenticated;
