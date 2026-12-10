# Education Center — LiveKit integration

This repository contains the first server-side step for live education sessions:
`supabase/functions/education-room-token/index.ts`.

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

1. Review and apply migrations `20261210000100_education_center_foundation.sql` and `20261210000200_secure_education_audience.sql` only after approval.
2. Configure the three LiveKit secrets above in the target Supabase project.
3. Deploy the `education-room-token` Edge Function.
4. Integrate a browser client using the LiveKit client SDK; invoke this endpoint only after the user selects a session.
5. Test with one enrolled employee, one unregistered employee, one manager, an inactive account, and a session outside the allowed status.

No production migration, secret, Edge Function deployment, or LiveKit project has been changed by this repository commit.

## Current limitations

This endpoint only issues participant tokens. It does not yet connect the browser to a room, create a recording, configure LiveKit Egress, or store recordings. Recording requires a separately configured Egress destination and storage policy; it must not be presented as active until end-to-end testing succeeds.
