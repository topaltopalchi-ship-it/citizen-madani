# Education session recording setup

This feature is committed for review only. It is not deployed and no production secrets or database migrations have been changed.

## Architecture

- A signed-in admin or education manager starts/stops room-composite recording through the `education-recording-control` Edge Function.
- LiveKit Egress records the room to an MP4 object in the private Supabase Storage bucket `education-recordings`.
- The browser never receives LiveKit API secrets or S3 credentials.
- LiveKit sends `egress_ended` to `education-recording-webhook`; the function verifies the signed webhook and updates the recording metadata.
- Staff can create a time-limited signed URL only for completed recordings of courses they are allowed to access.

## Database migrations

The migration `20261210000300_education_recordings.sql` creates the recording metadata table, private bucket, and recording-related read policies. **It is not the only migration required to set up the education center, and it must not be treated as a standalone database setup.**

Review and apply the complete ten-migration education sequence below, in timestamp order, to the isolated `madani-dev` project only and only after explicit approval. Do not run only the recording migration, skip earlier prerequisites, or apply this checklist to production.

1. `20261210000100_education_center_foundation.sql`
2. `20261210000200_secure_education_audience.sql`
3. `20261210000300_education_recordings.sql`
4. `20261210000400_education_session_capacity.sql`
5. `20261211000100_education_enrollment_summary.sql`
6. `20261211000200_education_attendance_webhook.sql`
7. `20261211000300_attendance_audience_revalidation.sql`
8. `20261211000400_attendance_event_ordering.sql`
9. `20261211000500_education_management_certificates.sql`
10. `20261211000600_enrolled_recording_access.sql`

The final migration also adds education management reports, certificate issuance and public verification, and safe recording archival. Certificate QR generation is local to the browser and supports verification URLs up to 106 UTF-8 bytes; the UI falls back to manual verification when the URL is longer.

No database migration is applied by these instructions or by this documentation change.

## Required server-side secrets

Configure these as Supabase Edge Function secrets; never add them to Vite variables or source code:

- `LIVEKIT_URL`: LiveKit websocket URL, beginning with `wss://`.
- `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`: server credentials from the LiveKit project.
- `RECORDING_S3_ENDPOINT`: Supabase Storage S3 endpoint, preferably the direct storage hostname, e.g. `https://PROJECT_REF.storage.supabase.co/storage/v1/s3`.
- `RECORDING_S3_REGION`: exact region shown in Supabase Storage S3 settings.
- `RECORDING_S3_ACCESS_KEY` and `RECORDING_S3_SECRET`: S3 credentials generated in Supabase Storage settings.
- `RECORDING_S3_BUCKET`: `education-recordings`.
- `SUPABASE_SERVICE_ROLE_KEY`: required only by the webhook function to update metadata after LiveKit reports that egress has ended. Keep it server-side.

Supabase S3 access keys bypass Storage RLS, so they must only be stored as server-side secrets and never exposed to users. Use the private bucket and the signed-URL access path in the application.

## Deploy and configure (after approval)

1. After the complete migration sequence above has been reviewed and approved for the isolated development project, enable S3 protocol and generate S3 credentials in Supabase Storage settings.
2. Add the secrets above to Supabase Edge Functions.
3. Deploy `education-recording-control` and `education-recording-webhook`. The control function keeps JWT verification enabled; the webhook function is configured with JWT verification disabled because it validates LiveKit's signed Authorization header itself.
4. In the **development** LiveKit project, add a webhook URL using the `madani-dev` project reference:
   `https://<MADANI_DEV_PROJECT_REF>.supabase.co/functions/v1/education-recording-webhook`
   Replace the placeholder with the actual development project reference before saving. Never use the production Supabase project reference here. Subscribe to `egress_ended`. The webhook function verifies the signature with the LiveKit API key and secret.
5. Start a test class with two accounts, start recording, stop recording, wait for the signed webhook, and verify that the MP4 appears in the private bucket and is visible only to authorized users.

## Limitations

- This code does not deploy services, configure secrets, or apply the migrations.
- LiveKit Egress availability depends on the selected LiveKit plan/project. Self-hosted LiveKit requires Egress service deployment.
- Recording must be announced to participants before it starts. The class UI shows a recording state while active.
- Playback URLs are short-lived signed URLs; they are not public links.
