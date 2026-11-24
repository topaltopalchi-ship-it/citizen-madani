create table if not exists public.empathy_requests (
 id uuid primary key default gen_random_uuid(),
 created_by uuid not null references auth.users(id) on delete cascade,
 source text not null default 'employee' check (source in ('employee','manager_campaign')),
 category text not null check (category in ('administrative_guidance','rare_medicine','financial','spiritual','medical_support','family_support','donation_campaign','other')),
 support_modes text[] not null default array['information']::text[],
 title text not null check (char_length(trim(title)) between 5 and 160),
 description text not null check (char_length(trim(description)) between 10 and 10000),
 is_anonymous boolean not null default false,
 contact_preference text not null default 'in_app' check (contact_preference in ('in_app','manager')),
 status text not null default 'open' check (status in ('open','fulfilled','closed','published')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint empathy_support_modes_valid check (support_modes <@ array['information','material','spiritual','volunteer']::text[])
);
create index if not exists empathy_requests_status_created_idx on public.empathy_requests(status,created_at desc);
create index if not exists empathy_requests_created_by_idx on public.empathy_requests(created_by,created_at desc);
alter table public.empathy_requests enable row level security;
revoke all on public.empathy_requests from anon;
grant select,insert,update on public.empathy_requests to authenticated;
create policy empathy_read_open_or_own_or_admin on public.empathy_requests for select to authenticated using (status in ('open','published') or created_by=(select auth.uid()) or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role in ('admin','hospital_management','hospital_president')));
create policy empathy_create_self_request on public.empathy_requests for insert to authenticated with check (created_by=(select auth.uid()) and source='employee');
create policy empathy_create_manager_campaign on public.empathy_requests for insert to authenticated with check (created_by=(select auth.uid()) and source='manager_campaign' and exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='admin'));
create policy empathy_admin_update on public.empathy_requests for update to authenticated using (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='admin')) with check (exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='admin'));
create table if not exists public.empathy_responses (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.empathy_requests(id) on delete cascade,
 responder_id uuid not null references auth.users(id) on delete cascade,
 support_mode text not null check (support_mode in ('information','material','spiritual','volunteer')),
 message text not null check (char_length(trim(message)) between 2 and 4000),
 created_at timestamptz not null default now()
);
create index if not exists empathy_responses_request_created_idx on public.empathy_responses(request_id,created_at);
alter table public.empathy_responses enable row level security;
revoke all on public.empathy_responses from anon;
grant select,insert on public.empathy_responses to authenticated;
create policy empathy_response_read_participants on public.empathy_responses for select to authenticated using (responder_id=(select auth.uid()) or exists(select 1 from public.empathy_requests r where r.id=request_id and (r.created_by=(select auth.uid()) or exists(select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='admin'))));
create policy empathy_response_create on public.empathy_responses for insert to authenticated with check (responder_id=(select auth.uid()) and exists(select 1 from public.empathy_requests r where r.id=request_id and r.status in ('open','published') and r.created_by<>(select auth.uid())));
