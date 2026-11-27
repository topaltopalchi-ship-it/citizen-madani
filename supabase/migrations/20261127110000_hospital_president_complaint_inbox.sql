-- Restrict complaint review to the active hospital president and add private replies.
alter table public.employee_complaints enable row level security;
do $$
declare p record;
begin
 for p in select policyname from pg_policies where schemaname='public' and tablename='employee_complaints' loop
  execute format('drop policy if exists %I on public.employee_complaints',p.policyname);
 end loop;
end $$;
revoke select, update, delete on public.employee_complaints from anon, authenticated;
grant select, insert on public.employee_complaints to authenticated;
create policy employee_complaints_insert_own on public.employee_complaints
 for insert to authenticated with check (employee_id=(select auth.uid()));
create policy employee_complaints_president_read on public.employee_complaints
 for select to authenticated using (
  exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='hospital_president' and p.is_active=true)
);

create table if not exists public.employee_complaint_replies (
 id uuid primary key default gen_random_uuid(),
 complaint_id uuid not null references public.employee_complaints(id) on delete cascade,
 employee_id uuid not null references auth.users(id) on delete cascade,
 responder_id uuid not null references auth.users(id) on delete cascade,
 message text not null check (char_length(trim(message)) between 2 and 4000),
 created_at timestamptz not null default now()
);
create index if not exists employee_complaint_replies_employee_created_idx on public.employee_complaint_replies(employee_id,created_at desc);
create index if not exists employee_complaint_replies_complaint_created_idx on public.employee_complaint_replies(complaint_id,created_at);
alter table public.employee_complaint_replies enable row level security;
revoke all on public.employee_complaint_replies from anon;
grant select,insert on public.employee_complaint_replies to authenticated;
create policy employee_complaint_replies_read_own_or_president on public.employee_complaint_replies
 for select to authenticated using (
  employee_id=(select auth.uid())
  or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='hospital_president' and p.is_active=true)
 );
create policy employee_complaint_replies_president_insert on public.employee_complaint_replies
 for insert to authenticated with check (
  responder_id=(select auth.uid())
  and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='hospital_president' and p.is_active=true)
 );

drop policy if exists "Admins and hospital leadership read complaint audio" on storage.objects;
create policy "Only hospital president reads complaint audio"
 on storage.objects for select to authenticated using (
  bucket_id='employee-complaint-audio'
  and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='hospital_president' and p.is_active=true)
 );
