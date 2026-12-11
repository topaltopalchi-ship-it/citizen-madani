-- Restrict recording metadata and private MP4 access to enrolled staff.
-- Managers retain full access, including archived recordings; existing files are preserved.

drop policy if exists "Staff read unarchived completed eligible recordings" on public.education_recordings;
drop policy if exists "Enrolled staff read unarchived completed recordings" on public.education_recordings;
drop policy if exists "Enrolled staff and managers read unarchived completed recordings" on public.education_recordings;
create policy "Enrolled staff and managers read completed recordings"
on public.education_recordings for select to authenticated
using (
  status = 'completed'
  and (
    public.education_is_manager()
    or (
      archived_at is null
      and exists (
        select 1 from public.education_sessions s
        join public.education_enrollments e on e.session_id = s.id
        where s.id = education_recordings.session_id
          and e.user_id = (select auth.uid())
          and e.status = 'enrolled'
          and public.education_can_access_course(s.course_id)
      )
    )
  )
);

drop policy if exists "Staff read unarchived recording state for eligible sessions" on public.education_recordings;
drop policy if exists "Enrolled staff read unarchived recording state" on public.education_recordings;
drop policy if exists "Enrolled staff and managers read unarchived recording state" on public.education_recordings;
create policy "Enrolled staff and managers read recording state"
on public.education_recordings for select to authenticated
using (
  status in ('starting','active','stopping')
  and (
    public.education_is_manager()
    or (
      archived_at is null
      and exists (
        select 1 from public.education_sessions s
        join public.education_enrollments e on e.session_id = s.id
        where s.id = education_recordings.session_id
          and e.user_id = (select auth.uid())
          and e.status = 'enrolled'
          and public.education_can_access_course(s.course_id)
      )
    )
  )
);

drop policy if exists "Eligible staff read unarchived education recordings" on storage.objects;
drop policy if exists "Enrolled staff read unarchived education recordings" on storage.objects;
drop policy if exists "Enrolled staff and managers read unarchived education recordings" on storage.objects;
create policy "Enrolled staff and managers read education recordings"
on storage.objects for select to authenticated
using (
  bucket_id = 'education-recordings'
  and exists (
    select 1 from public.education_recordings r
    join public.education_sessions s on s.id = r.session_id
    where r.storage_path = name
      and r.status = 'completed'
      and (
        public.education_is_manager()
        or (
          r.archived_at is null
          and exists (
            select 1 from public.education_enrollments e
            where e.session_id = s.id
              and e.user_id = (select auth.uid())
              and e.status = 'enrolled'
              and public.education_can_access_course(s.course_id)
          )
        )
      )
  )
);
