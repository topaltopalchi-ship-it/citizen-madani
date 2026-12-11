-- Behavioral smoke tests for the education migrations.
-- Run only against the disposable PostgreSQL service created by GitHub Actions.
\set ON_ERROR_STOP on

insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','doctor@example.test'),
 ('10000000-0000-4000-8000-000000000002','staff@example.test'),
 ('10000000-0000-4000-8000-000000000003','manager@example.test'),
 ('10000000-0000-4000-8000-000000000004','admin@example.test'),
 ('10000000-0000-4000-8000-000000000005','unassigned@example.test'),
 ('10000000-0000-4000-8000-000000000006','mismatched-audience@example.test');

insert into public.employee_profiles(id,display_name,role,is_active,education_audience) values
 ('10000000-0000-4000-8000-000000000001','Doctor','employee',true,'physicians'),
 ('10000000-0000-4000-8000-000000000002','Staff','employee',true,'non_physicians'),
 ('10000000-0000-4000-8000-000000000003','Education Manager','education_manager',true,'unassigned'),
 ('10000000-0000-4000-8000-000000000004','Admin','admin',true,'unassigned'),
 ('10000000-0000-4000-8000-000000000005','Unassigned Staff','employee',true,'unassigned'),
 ('10000000-0000-4000-8000-000000000006','Mismatched Audience','employee',true,'physicians');

insert into public.education_courses(id,title,audience,status) values
 ('20000000-0000-4000-8000-000000000001','Physician Course','physicians','published'),
 ('20000000-0000-4000-8000-000000000002','Staff Course','non_physicians','published'),
 ('20000000-0000-4000-8000-000000000003','Everyone Course','all','published'),
 ('20000000-0000-4000-8000-000000000004','Draft Course','all','draft');

insert into public.education_sessions(id,course_id,title,starts_at,capacity) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Doctor Session',now(),null),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Staff Session',now(),null),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003','All Session',now(),1);

insert into public.education_materials(id,course_id,title,material_type,resource_url,is_published) values
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Doctor Notes','document','private://doctor',true),
 ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Staff Notes','document','private://staff',true);

insert into public.education_recordings(id,session_id,storage_path,status) values
 ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','doctor/session.mp4','completed'),
 ('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','staff/session.mp4','completed'),
 ('50000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','all/session.mp4','active');

insert into storage.objects(bucket_id,name) values
 ('education-recordings','doctor/session.mp4'),
 ('education-recordings','staff/session.mp4'),
 ('education-recordings','all/session.mp4');

-- Matching course audience alone must not grant access to recordings before enrollment.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare n integer; begin
  select count(*) into n from public.education_recordings;
  if n <> 0 then raise exception 'Unenrolled employee unexpectedly read recording metadata: %',n; end if;
  select count(*) into n from storage.objects;
  if n <> 0 then raise exception 'Unenrolled employee unexpectedly read recording files: %',n; end if;
end $$;
reset role;

insert into public.education_enrollments(session_id,user_id) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
 ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001'),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002');

-- Repeating an upsert for an existing active enrollment is idempotent,
-- even when that enrollment already occupies the session's final seat.
insert into public.education_enrollments(session_id,user_id,status)
values('30000000-0000-4000-8000-000000000003',
       '10000000-0000-4000-8000-000000000001','enrolled')
on conflict(session_id,user_id)
do update set status=excluded.status;
do $$ declare n integer; begin
  select count(*) into n from public.education_enrollments
  where session_id='30000000-0000-4000-8000-000000000003'
    and status='enrolled';
  if n <> 1 then
    raise exception 'Idempotent enrollment upsert changed seat count: expected 1, got %',n;
  end if;
end $$;

insert into public.education_attendance(session_id,user_id,joined_at,left_at,duration_seconds) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',now()-interval '30 minutes',now(),1800),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',now()-interval '20 minutes',now(),1200);

-- Doctor can read physician + all published courses, but not staff or draft courses.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare n integer; begin
  select count(*) into n from public.education_courses;
  if n <> 2 then raise exception 'Doctor course audience test failed: expected 2, got %',n; end if;
  select count(*) into n from public.education_sessions;
  if n <> 2 then raise exception 'Doctor session audience test failed: expected 2, got %',n; end if;
  select count(*) into n from public.education_materials;
  if n <> 1 then raise exception 'Doctor material audience test failed: expected 1, got %',n; end if;
  select count(*) into n from public.education_recordings;
  if n <> 2 then raise exception 'Doctor recording metadata test failed: expected 2, got %',n; end if;
  select count(*) into n from storage.objects;
  if n <> 1 then raise exception 'Doctor storage object test failed: expected 1 completed eligible MP4, got %',n; end if;
  select count(*) into n from public.education_attendance;
  if n <> 1 then raise exception 'Doctor attendance privacy test failed: expected own row only, got %',n; end if;
  begin
    insert into public.education_attendance(session_id,user_id)
    values('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001');
    raise exception 'Employee unexpectedly created attendance';
  exception when insufficient_privilege then null;
  end;
  update public.education_attendance set duration_seconds=9999
  where session_id='30000000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Employee unexpectedly updated attendance'; end if;
end $$;

reset role;

-- Only the signed-webhook service role may invoke the attendance processor.
do $$ begin
  if has_function_privilege('authenticated',
    'public.education_process_attendance_event(text,uuid,uuid,text,timestamptz)','execute') then
    raise exception 'Authenticated users must not execute the attendance webhook processor';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);

-- Staff may read eligible recording metadata, but cannot create or mutate recordings.
do $$ declare n integer; begin
  begin
    insert into public.education_recordings(session_id,storage_path,status)
    values('30000000-0000-4000-8000-000000000001','doctor/forbidden.mp4','completed');
    raise exception 'Employee unexpectedly created a recording';
  exception when insufficient_privilege then null;
  end;
  update public.education_recordings set status='failed'
  where id='50000000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Employee unexpectedly updated recording metadata'; end if;
  begin
    delete from public.education_recordings
    where id='50000000-0000-4000-8000-000000000001';
    raise exception 'Employee unexpectedly deleted recording metadata';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A doctor cannot enroll in a non-physician session or change their own audience.
do $$ begin
  begin
    insert into public.education_enrollments(session_id,user_id)
    values('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001');
    raise exception 'Ineligible enrollment unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.employee_profiles set education_audience='non_physicians'
    where id='10000000-0000-4000-8000-000000000001';
    raise exception 'Self-service audience change unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'Self-service audience change unexpectedly succeeded' then raise; end if;
  end;
end $$;

reset role;

-- Enrolled employee with a physician audience is deliberately assigned to a non-physician session.
insert into public.education_enrollments(session_id,user_id)
values('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000006');

-- LiveKit join/leave processing is idempotent and accumulates reconnect time.
set role service_role;
do $attendance_events$
declare
  joined_one timestamptz := now() - interval '30 minutes';
  left_one timestamptz;
  joined_two timestamptz;
  left_two timestamptz;
  result text;
begin
  left_one := joined_one + interval '10 minutes';
  joined_two := left_one + interval '10 minutes';
  left_two := joined_two + interval '5 minutes';

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_joined', joined_one);
  if result <> 'joined' then raise exception 'First join failed: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_joined', joined_one);
  if result <> 'duplicate' then raise exception 'Duplicate join was not idempotent: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_left', left_one);
  if result <> 'left' then raise exception 'First leave failed: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_left', left_one);
  if result <> 'duplicate' then raise exception 'Duplicate leave was not idempotent: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_joined', joined_two);
  if result <> 'joined' then raise exception 'Rejoin failed: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'participant_left', left_two);
  if result <> 'left' then raise exception 'Second leave failed: %', result; end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'participant_joined', joined_one);
  if result <> 'ignored_not_enrolled' then
    raise exception 'Unenrolled staff should not be counted: %', result;
  end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000006',
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000006',
    'participant_joined', joined_one);
  if result <> 'ignored_not_eligible' then
    raise exception 'Enrolled employee with mismatched audience must not be counted: %', result;
  end if;
end
$attendance_events$;
reset role;

-- Verify cumulative duration outside the restricted webhook service role.
do $attendance_assertions$
declare
  total_seconds integer;
  stored_join timestamptz;
  stored_left timestamptz;
  expected_join timestamptz := now() - interval '10 minutes';
  expected_left timestamptz := now() - interval '5 minutes';
begin
  select duration_seconds, joined_at, left_at
    into total_seconds, stored_join, stored_left
  from public.education_attendance
  where session_id='30000000-0000-4000-8000-000000000003'
    and user_id='10000000-0000-4000-8000-000000000001';
  if total_seconds <> 900 then
    raise exception 'Reconnect duration should total 900 seconds, got %', total_seconds;
  end if;
  if abs(extract(epoch from (stored_join - expected_join))) > 1
     or abs(extract(epoch from (stored_left - expected_left))) > 1 then
    raise exception 'Reconnected attendance timestamps were not updated correctly';
  end if;
end
$attendance_assertions$;

-- Aggregate capacity is available to eligible staff without exposing user identities.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $enrollment_summary$ declare n integer; total integer; remaining integer; begin
  select enrolled_count::integer into n
  from public.education_session_enrollment_summary()
  where session_id='30000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'Enrollment summary count failed: expected 1, got %',n; end if;
  select count(*) into total from public.education_session_enrollment_summary();
  if total <> 2 then raise exception 'Enrollment summary audience filtering failed: expected 2 sessions, got %',total; end if;
  select remaining_capacity into remaining
  from public.education_session_enrollment_summary()
  where session_id='30000000-0000-4000-8000-000000000003';
  if remaining <> 0 then raise exception 'Remaining capacity calculation failed: expected 0, got %',remaining; end if;
end $enrollment_summary$;
reset role;

-- Non-physician sees only non-physician + all published content.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare n integer; begin
  select count(*) into n from public.education_courses;
  if n <> 2 then raise exception 'Non-physician course audience test failed: expected 2, got %',n; end if;
  select count(*) into n from public.education_attendance;
  if n <> 1 then raise exception 'Staff attendance privacy test failed: expected own row only, got %',n; end if;
  select count(*) into n from public.education_recordings;
  if n <> 1 then raise exception 'Non-physician recording metadata test failed: expected enrolled session only (1), got %',n; end if;
  select count(*) into n from storage.objects;
  if n <> 1 then raise exception 'Non-physician storage object test failed: expected 1, got %',n; end if;
end $$;
reset role;

-- Unassigned employees can see only courses explicitly published to everyone.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ declare n integer; begin
  select count(*) into n from public.education_courses;
  if n <> 1 then raise exception 'Unassigned course access test failed: expected only all-audience course, got %',n; end if;
  select count(*) into n from public.education_sessions;
  if n <> 1 then raise exception 'Unassigned session access test failed: expected only all-audience session, got %',n; end if;
  select count(*) into n from public.education_recordings;
  if n <> 0 then raise exception 'Unassigned employee without enrollment unexpectedly read recording state: %',n; end if;
  select count(*) into n from storage.objects;
  if n <> 0 then raise exception 'Unassigned storage access test failed: no completed all-audience recording exists, got %',n; end if;
end $$;
reset role;

-- Education manager sees all education records and can administer courses.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare n integer; begin
  if not public.education_is_manager() then raise exception 'Education manager role was not recognized'; end if;
  select count(*) into n from public.education_courses;
  if n <> 4 then raise exception 'Manager course access test failed: expected 4, got %',n; end if;
  select count(*) into n from public.education_attendance;
  if n <> 3 then raise exception 'Manager attendance access test failed: expected 3 rows, got %',n; end if;
  select count(*) into n from public.education_recordings;
  if n <> 3 then raise exception 'Manager recording access test failed: expected 3, got %',n; end if;
  select count(*) into n from storage.objects;
  if n <> 3 then raise exception 'Manager storage access test failed: expected 3, got %',n; end if;
end $$;
insert into public.education_courses(title,audience,status)
values('Manager Created Course','all','draft');
do $$ begin
  begin
    insert into public.education_enrollments(session_id,user_id)
    values('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002');
    raise exception 'Enrollment beyond session capacity unexpectedly succeeded';
  exception when check_violation then null;
  end;
end $$;
-- Capacity cannot be reduced below the number of active enrollments.
insert into public.education_enrollments(session_id,user_id)
values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');
do $$ begin
  begin
    update public.education_sessions
    set capacity=1
    where id='30000000-0000-4000-8000-000000000001';
    raise exception 'Session capacity was reduced below active enrollment count';
  exception when check_violation then null;
  end;
end $$;
do $$ begin
  begin
    update public.employee_profiles
    set education_audience='physicians'
    where id='10000000-0000-4000-8000-000000000002';
    raise exception 'Education manager unexpectedly changed a staff audience';
  exception when raise_exception then
    if sqlerrm = 'Education manager unexpectedly changed a staff audience' then raise; end if;
  end;
end $$;
insert into public.role_email_access(email,role,is_active)
values('manager-invite@example.test','education_manager',true);
do $$ begin
  begin
    insert into public.role_email_access(email,role,is_active)
    values('second-manager-invite@example.test','education_manager',true);
    raise exception 'Second active education manager invitation unexpectedly succeeded';
  exception when unique_violation then null;
  end;
end $$;

reset role;

-- A session cannot have two concurrent recordings, even under a race.
do $$ begin
  begin
    insert into public.education_recordings(session_id,storage_path,status)
    values('30000000-0000-4000-8000-000000000003','all/session-second.mp4','starting');
    raise exception 'Second concurrent recording unexpectedly succeeded';
  exception when unique_violation then null;
  end;
end $$;
-- Schema/bucket invariants.
do $$ declare n integer; is_public boolean; mime text[]; begin
  select count(*) into n from pg_indexes where schemaname='public' and indexname='education_recordings_one_active_per_session';
  if n <> 1 then raise exception 'Missing one-active-recording partial unique index'; end if;
  select public,allowed_mime_types into is_public,mime from storage.buckets where id='education-recordings';
  if is_public is distinct from false then raise exception 'Education recordings bucket must be private'; end if;
  if not ('video/mp4'=any(mime)) then raise exception 'Education recordings bucket must allow video/mp4'; end if;
end $$;

-- Out-of-order LiveKit events: retain a leave that arrives before its join.
insert into public.education_sessions(id,course_id,title,starts_at)
values('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003','Out of order test',now());
insert into public.education_enrollments(session_id,user_id)
values('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001');

set role service_role;
do $attendance_ordering$
declare
  join_at timestamptz := now() - interval '8 minutes';
  leave_at timestamptz := now() - interval '6 minutes';
  result text;
  stored_join timestamptz;
  stored_left timestamptz;
  total_seconds integer;
begin
  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000007',
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'participant_left', leave_at);
  if result <> 'queued_leave' then
    raise exception 'Leave-before-join should be queued, got %', result;
  end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000008',
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'participant_joined', join_at);
  if result <> 'joined_and_left' then
    raise exception 'Delayed earlier join should pair with queued leave, got %', result;
  end if;

  result := public.education_process_attendance_event(
    '90000000-0000-4000-8000-000000000009',
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'participant_joined', now() - interval '7 minutes');
  if result <> 'ignored_stale_join' then
    raise exception 'A stale join must not reopen a closed attendance row, got %', result;
  end if;
end
$attendance_ordering$;
reset role;

-- Verify the paired timestamps against the immutable webhook event ledger as the database owner.
do $attendance_ordering_assertions$
declare
  stored_join timestamptz;
  stored_left timestamptz;
  total_seconds integer;
  event_join timestamptz;
  event_leave timestamptz;
begin
  select a.joined_at,a.left_at,a.duration_seconds,ej.occurred_at,el.occurred_at
    into stored_join,stored_left,total_seconds,event_join,event_leave
  from public.education_attendance a
  join public.education_attendance_events ej
    on ej.session_id=a.session_id and ej.user_id=a.user_id
   and ej.event_id='90000000-0000-4000-8000-000000000008'
  join public.education_attendance_events el
    on el.session_id=a.session_id and el.user_id=a.user_id
   and el.event_id='90000000-0000-4000-8000-000000000007'
  where a.session_id='30000000-0000-4000-8000-000000000004'
    and a.user_id='10000000-0000-4000-8000-000000000001';
  if stored_join <> event_join or stored_left <> event_leave or total_seconds <> 120 then
    raise exception 'Out-of-order attendance pairing failed: joined %, left %, duration %',
      stored_join,stored_left,total_seconds;
  end if;
end
$attendance_ordering_assertions$;


-- Certificate issuance is based on server-recorded attendance, not enrollment alone.
insert into public.education_sessions(id,course_id,title,starts_at,ends_at,status)
values(
 '30000000-0000-4000-8000-000000000005',
 '20000000-0000-4000-8000-000000000003',
 'Certificate eligibility test',
 now()-interval '20 minutes',
 now()-interval '10 minutes',
 'completed'
);
insert into public.education_enrollments(session_id,user_id)
values('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001');
insert into public.education_attendance(session_id,user_id,joined_at,left_at,duration_seconds)
values(
 '30000000-0000-4000-8000-000000000005',
 '10000000-0000-4000-8000-000000000001',
 now()-interval '19 minutes',
 now()-interval '10 minutes',
 540
);
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $certificate_issue$
declare issued integer; token uuid; valid boolean; participant text; course text;
begin
  issued := public.education_issue_session_certificates(
    '30000000-0000-4000-8000-000000000005',80);
  if issued <> 1 then raise exception 'Expected one eligible certificate, issued %',issued; end if;
  select verification_token into token
  from public.education_certificates
  where session_id='30000000-0000-4000-8000-000000000005'
    and user_id='10000000-0000-4000-8000-000000000001';
  select v.is_valid,v.participant_name,v.course_title
    into valid,participant,course
  from public.education_verify_certificate(token) v;
  if valid is distinct from true or participant <> 'Doctor' or course <> 'Everyone Course' then
    raise exception 'Certificate verification returned incorrect public fields';
  end if;
end
$certificate_issue$;
reset role;
do $certificate_privacy$
begin
  if has_table_privilege('anon','public.education_certificates','select') then
    raise exception 'Anonymous users must not directly read certificate records';
  end if;
  if has_column_privilege('authenticated','public.education_certificates','revoked_at','update') is distinct from true then
    raise exception 'Authenticated role must be able to update the revocation timestamp subject to RLS';
  end if;
  if has_column_privilege('authenticated','public.education_certificates','verification_token','update') then
    raise exception 'Authenticated role must not be able to update certificate verification tokens';
  end if;
  if has_column_privilege('authenticated','public.education_certificates','user_id','update') then
    raise exception 'Authenticated role must not be able to change certificate ownership';
  end if;
end
$certificate_privacy$;

-- Public verification is available to anon only through the unguessable token.
reset role;
update public.education_certificates
set verification_token='90000000-0000-4000-8000-000000000001'
where session_id='30000000-0000-4000-8000-000000000005'
  and user_id='10000000-0000-4000-8000-000000000001';
set role anon;
do $certificate_public_verification$
declare valid boolean; participant text;
begin
  select v.is_valid,v.participant_name into valid,participant
  from public.education_verify_certificate('90000000-0000-4000-8000-000000000001') v;
  if valid is distinct from true or participant <> 'Doctor' then
    raise exception 'Anonymous token verification did not return the expected public result';
  end if;
end
$certificate_public_verification$;
reset role;

-- Verify revocation, employee isolation and safe re-issuance with token rotation.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $certificate_revoke$
declare token uuid; valid boolean; issued integer; participant text; course text; session_name text; issued_at timestamptz;
begin
  select verification_token into token
  from public.education_certificates
  where session_id='30000000-0000-4000-8000-000000000005'
    and user_id='10000000-0000-4000-8000-000000000001';
  update public.education_certificates
  set revoked_at=now()
  where session_id='30000000-0000-4000-8000-000000000005'
    and user_id='10000000-0000-4000-8000-000000000001';
  select v.is_valid,v.participant_name,v.course_title,v.session_title,v.issued_at
    into valid,participant,course,session_name,issued_at
  from public.education_verify_certificate(token) v;
  if valid is distinct from false then
    raise exception 'Revoked certificate must fail public verification';
  end if;
  if participant is not null or course is not null or session_name is not null or issued_at is not null then
    raise exception 'Revoked certificate verification must not disclose participant or certificate metadata';
  end if;
  issued := public.education_issue_session_certificates(
    '30000000-0000-4000-8000-000000000005',80);
  if issued <> 1 then raise exception 'Expected one re-issued certificate'; end if;
  if exists (
    select 1 from public.education_certificates
    where session_id='30000000-0000-4000-8000-000000000005'
      and user_id='10000000-0000-4000-8000-000000000001'
      and revoked_at is not null
  ) then raise exception 'Re-issued certificate must be active'; end if;
  if (select verification_token from public.education_certificates
      where session_id='30000000-0000-4000-8000-000000000005'
        and user_id='10000000-0000-4000-8000-000000000001') = token then
    raise exception 'Re-issuance must rotate the public verification token';
  end if;
end
$certificate_revoke$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $certificate_employee_cannot_revoke$
declare affected integer;
begin
  update public.education_certificates
  set revoked_at=now()
  where session_id='30000000-0000-4000-8000-000000000005'
    and user_id='10000000-0000-4000-8000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'Regular employees must not be able to revoke certificates';
  end if;
end
$certificate_employee_cannot_revoke$;
reset role;

-- Even education managers may only update the revocation timestamp, not identity or token fields.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $certificate_column_privileges$
begin
  begin
    update public.education_certificates
    set verification_token=gen_random_uuid()
    where session_id='30000000-0000-4000-8000-000000000005'
      and user_id='10000000-0000-4000-8000-000000000001';
    raise exception 'Managers must not be able to alter certificate verification tokens';
  exception when insufficient_privilege then
    null;
  end;
end
$certificate_column_privileges$;
reset role;


-- Archiving a recording hides it from staff while preserving the database row and file.
update public.education_recordings
set archived_at=now()
where id='50000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $recording_archive_staff$
declare n integer;
begin
  select count(*) into n from public.education_recordings
  where id='50000000-0000-4000-8000-000000000001';
  if n <> 0 then raise exception 'Archived recording metadata leaked to staff'; end if;
  select count(*) into n from storage.objects where name='doctor/session.mp4';
  if n <> 0 then raise exception 'Archived recording file leaked to staff'; end if;
end
$recording_archive_staff$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $recording_archive_manager$
declare n integer;
begin
  select count(*) into n from public.education_recordings
  where id='50000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'Manager must retain access to archived recording metadata'; end if;
  select count(*) into n from storage.objects where name='doctor/session.mp4';
  if n <> 1 then raise exception 'Manager must retain access to archived recording file'; end if;
end
$recording_archive_manager$;
reset role;

\echo 'EDUCATION MIGRATION SMOKE TESTS PASSED'

-- Hard-delete protection: education history must not be removable through authenticated table grants.
do $$ declare table_name text; begin
  foreach table_name in array array[
    'education_courses',
    'education_sessions',
    'education_materials',
    'education_enrollments',
    'education_attendance',
    'education_recordings'
  ] loop
    if has_table_privilege('authenticated',format('public.%I',table_name),'DELETE') then
      raise exception 'Authenticated role must not have DELETE privilege on %',table_name;
    end if;
  end loop;

  -- No education-owned foreign key may cascade-delete dependent history.
  if exists (
    select 1
    from pg_constraint c
    join pg_class child on child.oid=c.conrelid
    join pg_namespace n on n.oid=child.relnamespace
    where c.contype='f'
      and n.nspname='public'
      and child.relname like 'education_%'
      and c.confdeltype='c'
  ) then
    raise exception 'Education foreign keys must not use ON DELETE CASCADE';
  end if;
end $$;

