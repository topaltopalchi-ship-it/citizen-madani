-- Let assigned case handlers process their queue through narrowly scoped RPCs.
-- Direct table updates are disabled; assignment and review actions are validated server-side.
revoke update on public.personnel_cases from authenticated;
revoke update (status, admin_response, reviewed_by, reviewed_at, updated_at, assigned_to)
  on public.personnel_cases from authenticated;

drop policy if exists "Admins review personnel cases" on public.personnel_cases;
drop policy if exists "Admins and assigned employees process personnel cases" on public.personnel_cases;

create or replace function public.assign_personnel_case(
  p_case_id uuid,
  p_assigned_to uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_citizen_madani_active_employee()
     or not public.is_citizen_madani_admin() then
    raise exception 'not authorized to assign personnel cases';
  end if;

  if p_assigned_to is not null and not exists (
    select 1 from public.employee_profiles ep
    where ep.id = p_assigned_to and ep.is_active = true
  ) then
    raise exception 'assignee must be an active employee';
  end if;

  update public.personnel_cases
  set assigned_to = p_assigned_to,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_case_id;

  if not found then
    raise exception 'personnel case not found';
  end if;
end;
$$;

create or replace function public.process_personnel_case(
  p_case_id uuid,
  p_status text default null,
  p_response text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_citizen_madani_active_employee() then
    raise exception 'active employee account required';
  end if;

  if p_status is not null and p_status not in ('reviewing','waiting_employee','completed','rejected') then
    raise exception 'invalid personnel case status';
  end if;

  if p_response is not null and char_length(p_response) > 3000 then
    raise exception 'response is too long';
  end if;

  if p_status is null and p_response is null then
    raise exception 'no case changes supplied';
  end if;

  update public.personnel_cases
  set status = coalesce(p_status, status),
      admin_response = coalesce(p_response, admin_response),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_case_id
    and (
      public.is_citizen_madani_admin()
      or assigned_to = auth.uid()
    );

  if not found then
    raise exception 'not authorized or personnel case not found';
  end if;
end;
$$;

revoke all on function public.assign_personnel_case(uuid, uuid) from public, anon;
revoke all on function public.process_personnel_case(uuid, text, text) from public, anon;
grant execute on function public.assign_personnel_case(uuid, uuid) to authenticated;
grant execute on function public.process_personnel_case(uuid, text, text) to authenticated;

comment on function public.assign_personnel_case(uuid, uuid) is
  'Administrator-only personnel case assignment; only active employees may be selected.';
comment on function public.process_personnel_case(uuid, text, text) is
  'Allows an authorized administrator or the currently assigned active employee to update case status and response.';
