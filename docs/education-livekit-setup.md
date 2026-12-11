# Education Center — LiveKit integration

This branch contains the LiveKit integration for live education sessions:

- `supabase/functions/education-room-token/index.ts` securely issues participant tokens.
- `src/LiveClassRoom.tsx` connects the browser to the LiveKit room and handles camera, microphone, participant media, and mobile audio-playback recovery.
- Recording and private archive are implemented separately; see `docs/education-recording-setup.md`.

## What the endpoint does

- Accepts an authenticated Supabase user and an education `session_id`.
- Confirms that the user's employee profile is active.
- Allows only an active admin / education manager, or an active employee with an enrolled registration.
- Uses the existing session and course Row Level Security policies to ensure the caller can access the course audience.
- Issues a LiveKit participant token for the room derived from the session UUID.
- Limits the token lifetime to 10 minutes and keeps the LiveKit API secret on the server.

Only sessions with status `scheduled` or `live` can issue a token. The endpoint does not accept a room name or participant identity from the client.

## Required server-side secrets

Configure these as Supabase Edge Function secrets. Do not add them to the frontend, GitHub source, build variables exposed to the browser, or a mobile application package.

- `LIVEKIT_URL`: secure LiveKit WebSocket URL, beginning with `wss://`.
- `LIVEKIT_API_KEY`: LiveKit project API key.
- `LIVEKIT_API_SECRET`: matching LiveKit API secret.

The Supabase Edge Function runtime must also provide its normal `SUPABASE_URL` and `SUPABASE_ANON_KEY` environment values.

## Deployment prerequisites

1. Review the complete education migration sequence below. After explicit approval, apply all ten migrations in timestamp order to the isolated `madani-dev` project only. Do not apply an individual migration out of sequence, and never apply this checklist to production.
2. Configure the three LiveKit secrets above in the target Supabase project.
3. Deploy the `education-room-token` Edge Function.
4. Integrate a browser client using the LiveKit client SDK; invoke this endpoint only after the user selects a session.
5. Test with one enrolled employee, one unregistered employee, one manager, an inactive account, and a session outside the allowed status.

### Complete education migration sequence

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

The recording migration is one part of this sequence; it is not a standalone setup. The final migration adds management reports, certificate issuance and verification, and safe recording archival. Certificate QR codes are generated locally in the browser; the built-in encoder supports verification URLs up to 106 UTF-8 bytes. If a URL exceeds this limit, the interface displays a manual-verification fallback instead of crashing. Review dependencies and apply the full sequence in the order shown, only to the isolated development project and only after approval.

No production migration, secret, Edge Function deployment, or LiveKit project has been changed by this repository commit.

## Current limitations

The code is implemented in the branch but is not production-ready until the required database migrations, LiveKit/S3 secrets, Edge Functions, and LiveKit Egress webhook are configured and end-to-end tested. No production migration, secret, Edge Function deployment, or LiveKit project has been changed by this branch.
