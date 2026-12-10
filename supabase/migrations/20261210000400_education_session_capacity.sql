-- Enforce session capacity atomically for every enrollment write.
-- The session row lock serializes concurrent enrollments for the same session.
create or replace function public.education_enforce_session_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_capacity integer;
  active_enrollments integer;
begin
  if new.status <> 'enrolled' then
    return new;
  end if;

  select s.capacity
    into session_capacity
  from public.education_sessions s
  where s.id = new.session_id
  for update;

  if not found or session_capacity is null then
    return new;
  end if;

  select count(*)::integer
    into active_enrollments
  from public.education_enrollments e
  where e.session_id = new.session_id
    and e.status = 'enrolled'
    and e.id <> new.id;

  if active_enrollments >= session_capacity then
    raise exception 'ظرفیت این جلسه تکمیل شده است'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.education_enforce_session_capacity() from public, anon, authenticated;

drop trigger if exists education_enforce_session_capacity on public.education_enrollments;
create trigger education_enforce_session_capacity
before insert or update of session_id, status
on public.education_enrollments
for each row
execute function public.education_enforce_session_capacity();
