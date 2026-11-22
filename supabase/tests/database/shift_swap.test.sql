begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

-- Exercise the real auth.users trigger, manager authorization, request trigger,
-- deferred unique constraint, and two-row atomic assignment swap.
do $setup$
declare
  manager_id uuid := '00000000-0000-0000-0000-000000000001';
  employee_a uuid := '00000000-0000-0000-0000-000000000002';
  employee_b uuid := '00000000-0000-0000-0000-000000000003';
  shift_a uuid := '00000000-0000-0000-0000-000000000011';
  shift_b uuid := '00000000-0000-0000-0000-000000000012';
  request_id uuid := '00000000-0000-0000-0000-000000000021';
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
    (manager_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'tabrizlialtay@gmail.com', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (employee_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'integration-a@citizen-madani.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (employee_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'integration-b@citizen-madani.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  -- The Auth provisioning trigger creates new accounts as inactive. These
  -- fixtures represent accounts explicitly approved by the manager.
  update public.employee_profiles
    set is_active = true
    where id in (manager_id, employee_a, employee_b);

  update public.employee_profiles
    set role = 'admin'
    where id = manager_id;

  insert into public.work_shifts (
    id, employee_id, shift_date, shift_type, starts_at, ends_at, department, created_by
  ) values
    (shift_a, employee_a, current_date + 14, 'morning', '07:00', '14:00', 'آزمایش', manager_id),
    (shift_b, employee_b, current_date + 14, 'morning', '07:00', '14:00', 'آزمایش', manager_id);

  insert into public.shift_change_requests (
    id, requester_id, from_shift_id, to_shift_id, note
  ) values (request_id, employee_a, shift_a, shift_b, 'integration test');

  perform set_config('request.jwt.claim.sub', manager_id::text, true);

  update public.shift_change_requests
    set status = 'approved'
    where id = request_id;
end;
$setup$;

update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-000000000001';
select ok(not public.is_citizen_madani_admin(), 'the primary manager is denied while the Auth email is unconfirmed');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000001';
select ok(public.is_citizen_madani_admin(), 'the approved, confirmed primary manager is authorized');

update public.employee_profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000002';
do $claims$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true); end; $claims$;
select ok(not public.is_citizen_madani_admin(), 'a different active admin profile is denied');
update public.employee_profiles set role = 'employee' where id = '00000000-0000-0000-0000-000000000002';
do $claims$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true); end; $claims$;

select ok(
  (select condeferrable
   from pg_constraint
   where conrelid = 'public.work_shifts'::regclass
     and conname = 'work_shift_employee_slot_unique'),
  'same-employee/date/type uniqueness is deferrable'
);

select ok(
  (select coalesce(proconfig @> array['search_path=""'], false)
   from pg_proc
   where oid = 'public.apply_citizen_madani_shift_swap()'::regprocedure),
  'SECURITY DEFINER shift trigger pins an empty search_path'
);

select is(
  (select employee_id::text
   from public.work_shifts
   where id = '00000000-0000-0000-0000-000000000011'),
  '00000000-0000-0000-0000-000000000003',
  'source shift is assigned to the target employee after approval'
);

select is(
  (select employee_id::text
   from public.work_shifts
   where id = '00000000-0000-0000-0000-000000000012'),
  '00000000-0000-0000-0000-000000000002',
  'target shift is assigned to the requester after approval'
);

select is(
  (select status
   from public.shift_change_requests
   where id = '00000000-0000-0000-0000-000000000021'),
  'approved',
  'manager approval is persisted'
);

select is(
  (select reviewed_by::text
   from public.shift_change_requests
   where id = '00000000-0000-0000-0000-000000000021'),
  '00000000-0000-0000-0000-000000000001',
  'review actor is recorded from the authenticated manager'
);

select is(
  (select count(*)::int
   from public.employee_notifications
   where recipient_id = '00000000-0000-0000-0000-000000000002'
     and notification_type = 'shift_swap'
     and source_key = 'shift_swap:00000000-0000-0000-0000-000000000021:approved'),
  1,
  'approving a shift swap creates one durable notification for the requester'
);

insert into public.direct_messages (id, sender_id, recipient_id, body)
values (
  '00000000-0000-0000-0000-000000000031',
  '00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000002',
  'پیام آزمایشی اعلان'
);

select is(
  (select count(*)::int
   from public.employee_notifications
   where recipient_id = '00000000-0000-0000-0000-000000000002'
     and notification_type = 'direct_message'
     and source_key = 'direct_message:00000000-0000-0000-0000-000000000031'),
  1,
  'inserting a private message creates one durable notification for its recipient'
);

update public.shift_change_requests
  set note = 'same approved state'
  where id = '00000000-0000-0000-0000-000000000021';

select is(
  (select count(*)::int
   from public.employee_notifications
   where recipient_id = '00000000-0000-0000-0000-000000000002'
     and source_key = 'shift_swap:00000000-0000-0000-0000-000000000021:approved'),
  1,
  'replaying an unchanged shift decision does not duplicate its notification'
);

select * from finish();
rollback;
