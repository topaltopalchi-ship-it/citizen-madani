-- Route personnel cases to a named active employee and expose them in that employee's work queue.
alter table public.personnel_cases
  add column if not exists assigned_to uuid references public.employee_profiles(id) on delete set null;

create index if not exists personnel_cases_assignee_queue_idx
  on public.personnel_cases(assigned_to, status, created_at desc)
  where assigned_to is not null;

alter table public.personnel_case_events
  add column if not exists assigned_to uuid references public.employee_profiles(id) on delete set null;

alter table public.personnel_case_events
  drop constraint if exists personnel_case_events_event_type_check;
alter table public.personnel_case_events
  add constraint personnel_case_events_event_type_check
  check (event_type in ('created','status_changed','response_updated','assigned'));

-- Keep update rights limited to fields that the review workflow is allowed to change.
revoke update on public.personnel_cases from authenticated;
grant update (status, admin_response, reviewed_by, reviewed_at, updated_at, assigned_to)
  on public.personnel_cases to authenticated;

drop policy if exists "Employees and admins read personnel cases" on public.personnel_cases;
create policy "Owners assignees and admins read personnel cases"
  on public.personnel_cases for select to authenticated
  using (
    public.is_citizen_madani_active_employee()
    and (
      employee_id = auth.uid()
      or assigned_to = auth.uid()
      or public.is_citizen_madani_admin()
    )
  );

drop policy if exists "Case owners and admins read case history" on public.personnel_case_events;
drop policy if exists "Case participants and admins read case history" on public.personnel_case_events;
create policy "Case participants and admins read case history"
  on public.personnel_case_events for select to authenticated
  using (
    exists (
      select 1 from public.personnel_cases c
      where c.id = case_id
        and public.is_citizen_madani_active_employee()
        and (
          c.employee_id = auth.uid()
          or c.assigned_to = auth.uid()
          or public.is_citizen_madani_admin()
        )
    )
  );

create or replace function public.log_personnel_case_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.personnel_case_events(case_id, actor_id, event_type, new_status, note, assigned_to)
    values (new.id, auth.uid(), 'created', new.status, 'پرونده ایجاد شد', new.assigned_to);
    return new;
  end if;

  if old.assigned_to is distinct from new.assigned_to then
    insert into public.personnel_case_events(case_id, actor_id, event_type, old_status, new_status, note, assigned_to)
    values (new.id, auth.uid(), 'assigned', old.status, new.status,
      case when new.assigned_to is null then 'ارجاع پرونده برداشته شد' else 'مسئول پرونده تغییر کرد' end,
      new.assigned_to);
  elsif old.status is distinct from new.status then
    insert into public.personnel_case_events(case_id, actor_id, event_type, old_status, new_status, note, assigned_to)
    values (new.id, auth.uid(), 'status_changed', old.status, new.status, new.admin_response, new.assigned_to);
  elsif old.admin_response is distinct from new.admin_response then
    insert into public.personnel_case_events(case_id, actor_id, event_type, old_status, new_status, note, assigned_to)
    values (new.id, auth.uid(), 'response_updated', old.status, new.status, new.admin_response, new.assigned_to);
  end if;
  return new;
end;
$$;

drop trigger if exists personnel_case_event_audit on public.personnel_cases;
create trigger personnel_case_event_audit
  after insert or update of status, admin_response, assigned_to on public.personnel_cases
  for each row execute function public.log_personnel_case_event();

comment on column public.personnel_cases.assigned_to is
  'Active employee assigned by an authorized administrator to handle this case.';
