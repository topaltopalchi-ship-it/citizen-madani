import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  S3Upload,
} from "npm:livekit-server-sdk@2.20.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let recordingId: string | null = null;
  let egressId: string | null = null;
  let supabase: any = null;

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return reply({ error: "ابتدا وارد حساب مدیر آموزش شوید." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const livekitUrl = Deno.env.get("LIVEKIT_URL") ?? "";
    const livekitKey = Deno.env.get("LIVEKIT_API_KEY") ?? "";
    const livekitSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "";
    const s3Endpoint = Deno.env.get("RECORDING_S3_ENDPOINT") ?? "";
    const s3Region = Deno.env.get("RECORDING_S3_REGION") ?? "";
    const s3AccessKey = Deno.env.get("RECORDING_S3_ACCESS_KEY") ?? "";
    const s3Secret = Deno.env.get("RECORDING_S3_SECRET") ?? "";
    const s3Bucket = Deno.env.get("RECORDING_S3_BUCKET") ?? "education-recordings";

    if (!supabaseUrl || !anonKey || !livekitUrl || !livekitKey || !livekitSecret) {
      return reply({ error: "سرویس کلاس آنلاین هنوز پیکربندی نشده است." }, 503);
    }
    if (!s3Endpoint || !s3Region || !s3AccessKey || !s3Secret || s3Bucket !== "education-recordings") {
      return reply({ error: "فضای ذخیره‌سازی خصوصی ضبط جلسات هنوز پیکربندی نشده است." }, 503);
    }

    const livekitHost = new URL(livekitUrl);
    if (livekitHost.protocol !== "wss:") return reply({ error: "نشانی امن LiveKit معتبر نیست." }, 503);
    livekitHost.protocol = "https:";
    const storageEndpoint = new URL(s3Endpoint);
    if (storageEndpoint.protocol !== "https:") return reply({ error: "نشانی فضای ذخیره‌سازی باید HTTPS باشد." }, 503);

    supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: authError } = await supabase.auth.getUser(bearer);
    if (authError || !userData.user) return reply({ error: "نشست کاربری معتبر نیست." }, 401);
    const user = userData.user;

    const { data: profile, error: profileError } = await supabase
      .from("employee_profiles").select("role,is_active").eq("id", user.id).maybeSingle();
    if (profileError) return reply({ error: "بررسی نقش کاربر انجام نشد." }, 500);
    if (!profile || profile.is_active !== true || !["admin", "education_manager"].includes(profile.role)) {
      return reply({ error: "فقط مدیر سامانه یا مدیر آموزش اجازه کنترل ضبط را دارد." }, 403);
    }

    let body: unknown;
    try { body = await req.json(); } catch { return reply({ error: "درخواست معتبر نیست." }, 400); }
    const input = body as { action?: unknown; session_id?: unknown; recording_id?: unknown };
    if (!["start", "stop"].includes(String(input?.action)) ||
        typeof input?.session_id !== "string" || !UUID_PATTERN.test(input.session_id)) {
      return reply({ error: "عملیات یا شناسه جلسه معتبر نیست." }, 400);
    }
    const sessionId = input.session_id;
    const { data: session, error: sessionError } = await supabase
      .from("education_sessions")
      .select("id,status,recording_enabled")
      .eq("id", sessionId).maybeSingle();
    if (sessionError) return reply({ error: "دریافت اطلاعات جلسه انجام نشد." }, 500);
    if (!session) return reply({ error: "جلسه پیدا نشد." }, 404);
    if (session.recording_enabled !== true) return reply({ error: "ضبط برای این جلسه فعال نشده است." }, 403);
    if (!["scheduled", "live"].includes(session.status)) return reply({ error: "وضعیت جلسه اجازه ضبط نمی‌دهد." }, 409);

    const egress = new EgressClient(livekitHost.toString().replace(/\/$/, ""), livekitKey, livekitSecret);
    if (input.action === "start") {
      const storagePath = `${sessionId}/${crypto.randomUUID()}.mp4`;
      const { data: row, error: insertError } = await supabase
        .from("education_recordings")
        .insert({ session_id: sessionId, storage_path: storagePath, status: "starting", created_by: user.id })
        .select("id").single();
      if (insertError) {
        return reply({ error: insertError.code === "23505" ? "برای این جلسه ضبط فعالی وجود دارد." : "ثبت اطلاعات ضبط انجام نشد." }, 409);
      }
      recordingId = row.id;

      const file = new EncodedFileOutput({
        fileType: EncodedFileType.MP4,
        filepath: storagePath,
        disableManifest: true,
        output: {
          case: "s3",
          value: new S3Upload({
            accessKey: s3AccessKey,
            secret: s3Secret,
            bucket: s3Bucket,
            region: s3Region,
            endpoint: storageEndpoint.toString().replace(/\/$/, ""),
            forcePathStyle: true,
          }),
        },
      });
      try {
        const info = await egress.startRoomCompositeEgress(`cm-education-${sessionId}`, file);
        egressId = info.egressId;
        if (!egressId) throw new Error("LiveKit did not return an egress ID.");
        // Do not overwrite a terminal status if the completion webhook arrived first.
        const { data: activated, error: updateError } = await supabase
          .from("education_recordings")
          .update({ egress_id: egressId, status: "active" })
          .eq("id", recordingId)
          .eq("status", "starting")
          .select("id,status")
          .maybeSingle();
        if (updateError) throw updateError;

        // A very short recording can finish and its webhook can arrive before
        // this start request persists the Egress ID. In that case the guarded
        // update affects zero rows; return the authoritative database state.
        if (activated) return reply({ recording_id: recordingId, status: activated.status });
        const { data: latest, error: latestError } = await supabase
          .from("education_recordings")
          .select("id,status")
          .eq("id", recordingId)
          .maybeSingle();
        if (latestError) throw latestError;
        if (!latest) throw new Error("Recording row disappeared after Egress started.");
        return reply({ recording_id: recordingId, status: latest.status });
      } catch {
        if (egressId) await egress.stopEgress(egressId).catch(() => undefined);
        await supabase.from("education_recordings")
          .update({ status: "failed", ended_at: new Date().toISOString(), error_message: "شروع ضبط ناموفق بود." })
          .eq("id", recordingId)
          .in("status", ["starting", "active", "stopping"]);
        return reply({ error: "شروع ضبط از سرویس ویدئوکنفرانس ناموفق بود." }, 502);
      }
    }

    if (typeof input.recording_id !== "string" || !UUID_PATTERN.test(input.recording_id)) {
      return reply({ error: "شناسه ضبط معتبر نیست." }, 400);
    }
    const { data: activeRecording, error: recordingError } = await supabase
      .from("education_recordings")
      .select("id,egress_id,status")
      .eq("id", input.recording_id)
      .eq("session_id", sessionId)
      .maybeSingle();
    if (recordingError) return reply({ error: "دریافت وضعیت ضبط انجام نشد." }, 500);
    if (!activeRecording || !activeRecording.egress_id) return reply({ error: "ضبط فعالی برای توقف پیدا نشد." }, 404);
    if (!["starting", "active", "stopping"].includes(activeRecording.status)) {
      return reply({ error: "این ضبط قبلاً پایان یافته است." }, 409);
    }
    if (activeRecording.status === "stopping") return reply({ recording_id: activeRecording.id, status: "stopping" });

    // Persist the transition before calling LiveKit so a fast webhook cannot be
    // overwritten by a late "stopping" update.
    const { data: stoppingRecording, error: stopUpdateError } = await supabase
      .from("education_recordings")
      .update({ status: "stopping" })
      .eq("id", activeRecording.id)
      .in("status", ["starting", "active"])
      .select("id,status")
      .maybeSingle();
    if (stopUpdateError) return reply({ error: "ثبت وضعیت توقف ضبط انجام نشد." }, 500);
    if (!stoppingRecording) {
      // Another stop request or the completion webhook may have won the
      // conditional transition. Never issue a second Egress stop command.
      const { data: latest, error: latestError } = await supabase
        .from("education_recordings")
        .select("id,status")
        .eq("id", activeRecording.id)
        .maybeSingle();
      if (latestError) return reply({ error: "وضعیت ضبط قابل بررسی نیست؛ دوباره تلاش کنید." }, 500);
      if (latest && ["completed", "failed"].includes(latest.status)) {
        return reply({ recording_id: latest.id, status: latest.status });
      }
      if (latest?.status === "stopping") {
        return reply({ recording_id: latest.id, status: "stopping" });
      }
      return reply({ error: "وضعیت ضبط تغییر کرده است؛ فهرست ضبط‌ها را تازه‌سازی کنید." }, 409);
    }
    try {
      await egress.stopEgress(activeRecording.egress_id);
    } catch {
      // The Egress may have completed and its webhook may have committed the
      // terminal state just before stopEgress returned an error.
      const { data: latest, error: latestError } = await supabase
        .from("education_recordings")
        .select("id,status")
        .eq("id", activeRecording.id)
        .maybeSingle();
      if (latestError) return reply({ error: "وضعیت نهایی ضبط قابل بررسی نیست؛ دوباره وضعیت را بررسی کنید." }, 500);
      if (latest && ["completed", "failed"].includes(latest.status)) {
        return reply({ recording_id: activeRecording.id, status: latest.status });
      }
      await supabase.from("education_recordings")
        .update({ status: "active" })
        .eq("id", activeRecording.id)
        .eq("status", "stopping");
      return reply({ error: "ارسال فرمان توقف به LiveKit ناموفق بود؛ وضعیت ضبط را دوباره بررسی کنید." }, 502);
    }
    return reply({ recording_id: activeRecording.id, status: "stopping" });
  } catch {
    if (supabase && recordingId && !egressId) {
      await supabase.from("education_recordings")
        .update({ status: "failed", ended_at: new Date().toISOString(), error_message: "عملیات ضبط با خطا روبه‌رو شد." })
        .eq("id", recordingId);
    }
    return reply({ error: "عملیات ضبط با خطای غیرمنتظره روبه‌رو شد." }, 500);
  }
});
