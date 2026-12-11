import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { WebhookReceiver } from "npm:livekit-server-sdk@2.20.2";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const apiKey = Deno.env.get("LIVEKIT_API_KEY") ?? "";
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!apiKey || !apiSecret || !supabaseUrl || !serviceRoleKey) {
      return reply({ error: "Webhook receiver is not configured." }, 503);
    }

    const rawBody = await req.text();
    const authorization = req.headers.get("Authorization") ?? "";
    const receiver = new WebhookReceiver(apiKey, apiSecret);
    const event = await receiver.receive(rawBody, authorization);

    // Participant identity is the authenticated Supabase user UUID embedded
    // in the short-lived LiveKit token issued by education-room-token.
    if (event.event === "participant_joined" || event.event === "participant_left") {
      const roomName = event.room?.name ?? "";
      const roomMatch = roomName.match(/^cm-education-([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
      const identity = event.participant?.identity ?? "";
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const eventId = event.id ?? "";
      const createdAt = Number(event.createdAt);
      if (!roomMatch || !uuidPattern.test(identity) || !uuidPattern.test(eventId)
          || !Number.isFinite(createdAt) || createdAt <= 0) {
        return reply({ error: "Invalid participant event." }, 400);
      }
      const occurredAt = new Date(createdAt * 1000);
      if (!Number.isFinite(occurredAt.getTime())) {
        return reply({ error: "Invalid participant event timestamp." }, 400);
      }

      const supabase = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: result, error } = await supabase.rpc("education_process_attendance_event", {
        p_event_id: eventId,
        p_session_id: roomMatch[1],
        p_user_id: identity,
        p_event_type: event.event,
        p_occurred_at: occurredAt.toISOString(),
      });
      if (error) return reply({ error: "Attendance event processing failed." }, 500);
      return reply({ received: true, attendance: result });
    }

    if (event.event !== "egress_ended" || !event.egressInfo?.egressId) {
      return reply({ received: true, ignored: true });
    }

    const info = event.egressInfo;
    // EGRESS_COMPLETE is the only success terminal state. Treat failed,
    // aborted, limit-reached, or unknown terminal states as unsuccessful.
    const failed = Boolean(info.error) || Number(info.status) !== 3;
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const terminalUpdate = {
      status: failed ? "failed" : "completed",
      ended_at: new Date().toISOString(),
      error_message: failed ? String(info.error).slice(0, 500) : "",
    };
    const { data: matched, error } = await supabase
      .from("education_recordings")
      .update(terminalUpdate)
      .eq("egress_id", info.egressId)
      .in("status", ["starting", "active", "stopping"])
      .select("id");
    if (error) return reply({ error: "Recording status update failed." }, 500);

    // Egress can finish before the start request persists its egress_id.
    // Match that narrow startup window by the server-generated room name.
    if (!matched?.length && typeof info.roomName === "string") {
      const roomMatch = info.roomName.match(/^cm-education-([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
      let startedAtNs = 0n;
      try {
        startedAtNs = typeof info.startedAt === "bigint"
          ? info.startedAt
          : BigInt(String(info.startedAt ?? "0"));
      } catch {
        // A malformed optional timestamp must not invalidate an otherwise
        // authenticated webhook; it simply disables the narrow fallback.
      }
      if (roomMatch && startedAtNs > 0n) {
        // Only associate an unmatched event with a recording row created
        // immediately before that Egress began. This prevents a delayed
        // webhook from an older recording being attached to a newer one
        // in the same room.
        const egressStartedAtMs = Number(startedAtNs / 1_000_000n);
        const egressStartedAt = new Date(egressStartedAtMs).toISOString();
        const earliestCandidate = new Date(egressStartedAtMs - 60_000).toISOString();
        const { error: earlyError } = await supabase
          .from("education_recordings")
          .update({ ...terminalUpdate, egress_id: info.egressId })
          .eq("session_id", roomMatch[1])
          .is("egress_id", null)
          .eq("status", "starting")
          .gte("started_at", earliestCandidate)
          .lte("started_at", egressStartedAt);
        if (earlyError) return reply({ error: "Early recording completion update failed." }, 500);
      }
    }
    return reply({ received: true });
  } catch {
    return reply({ error: "Invalid LiveKit webhook signature or payload." }, 401);
  }
});
