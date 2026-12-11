# Education Center — development database preflight

This is a **read-only preflight** for the isolated Supabase project `madani-dev`.
It does not apply migrations, alter schemas, deploy Edge Functions, or touch production.

## Before running checks

- Confirm the Supabase Dashboard project is the development project `madani-dev` (project ref: `ituuaygngwbopicjowgs`).
- Do not use the production project.
- Open the SQL Editor and run only the SELECT queries below.
- Never paste database passwords, connection strings, access tokens, or service-role keys into chat or source control.
- If the migration history table or any expected object is missing, stop and investigate. Do not create or repair migration history manually.

## 1. Check recorded education migration versions

This query reads the Supabase CLI migration ledger and compares it with the ten education migrations expected by this branch.

```sql
with expected(version) as (
  values
    ('20261210000100'),
    ('20261210000200'),
    ('20261210000300'),
    ('20261210000400'),
    ('20261211000100'),
    ('20261211000200'),
    ('20261211000300'),
    ('20261211000400'),
    ('20261211000500'),
    ('20261211000600')
)
select
  e.version,
  (m.version is not null) as recorded_as_applied
from expected e
left join supabase_migrations.schema_migrations m
  on m.version = e.version
order by e.version;
```

Interpretation:
- All ten rows are `true`: the migration ledger records all nine versions. Continue with the object checks; this alone does not prove that the live schema is healthy.
- Any `false`: do not run the missing migrations yet. First compare the actual schema and migration files and determine whether an earlier/manual deployment occurred.
- An error that the ledger table is missing: stop. Do not create it manually.

## 2. Check required objects without reading business data

```sql
select
  to_regclass('public.education_courses') as education_courses,
  to_regclass('public.education_sessions') as education_sessions,
  to_regclass('public.education_enrollments') as education_enrollments,
  to_regclass('public.education_attendance') as education_attendance,
  to_regclass('public.education_attendance_events') as education_attendance_events,
  to_regclass('public.education_recordings') as education_recordings,
  to_regclass('public.education_certificates') as education_certificates,
  to_regclass('storage.buckets') as storage_buckets,
  to_regclass('storage.objects') as storage_objects;
```

A null value means the named relation is not present. Do not infer that a migration is safe to apply solely from this result.

## 3. Check the final migration's key columns

```sql
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'education_recordings' and column_name = 'archived_at')
    or
    (table_name = 'education_certificates' and column_name in
      ('verification_token', 'revoked_at', 'session_id', 'user_id'))
  )
order by table_name, column_name;
```

## Decision gate

Do not apply or repair any migration until all three read-only results have been reviewed against the repository's exact migration files. If the migration ledger and schema disagree, preserve the current database and investigate the discrepancy first.

After a separate explicit approval, migrations may be considered for the isolated development project only. This checklist never authorizes production changes.

## What CI has and has not verified

The GitHub Actions workflow applies the ten education migrations to a disposable PostgreSQL 17 test database, then runs the education smoke tests. That is useful automated coverage, but it is not a connection to `madani-dev`, not a backup, and not a production rehearsal.
