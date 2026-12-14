-- Permit authenticated users to issue DELETE statements on courses.
-- Row-level security remains enabled; the existing
-- "Education managers manage courses" ALL policy restricts rows to
-- active admin and education_manager profiles via education_is_manager().
grant delete on table public.education_courses to authenticated;
