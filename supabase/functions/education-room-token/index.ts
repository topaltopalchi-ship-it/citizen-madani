import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { AccessToken } from "npm:livekit-server-sdk@2.20.2";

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

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return reply({ error: "برای ورود به کلاس، ابتدا وارد حساب شوید." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const livekitUrl = Deno.env.get("LIVEKIT_URL") ?? "";
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY") ?? "";
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "";

    if (!supabaseUrl || !supabaseAnonKey || !livekitUrl || !livekitApiKey || !livekitApiSecret) {
      return reply({ error: "سرویس کلاس آنلاین هنوز توسط مدیر سامانه پیکربندی نشده است." }, 503);
    }

    let parsedLivekitUrl: URL;
    try {
      parsedLivekitUrl = new URL(livekitUrl);
    } catch {
      return reply({ error: "نشانی سرویس ویدئوکنفرانس معتبر نیست." }, 503);
    }
    if (parsedLivekitUrl.protocol !== "wss:") {
      return reply({ error: "نشانی سرویس ویدئوکنفرانس باید از اتصال امن استفاده کند." }, 503);
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: authError } = await supabase.auth.getUser(bearer);
    const user = userData.user;
    if (authError || !user) return reply({ error: "نشست کاربری معتبر نیست؛ دوباره وارد شوید." }, 401);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return reply({ error: "درخواست ارسال‌شده معتبر نیست." }, 400);
    }
    const sessionId = typeof body === "object" && body !== null && "session_id" in body
      ? (body as { session_id?: unknown }).session_id
      : null;
    if (typeof sessionId !== "string" || !UUID_PATTERN.test(sessionId)) {
      return reply({ error: "شناسه جلسه آموزشی معتبر نیست." }, 400);
    }

    const { data: profile, error: profileError } = await supabase
      .from("employee_profiles")
      .select("role,is_active,display_name")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) return reply({ error: "بررسی دسترسی کاربر انجام نشد." }, 500);
    if (!profile || profile.is_active !== true) {
      return reply({ error: "حساب کاربری فعال نیست." }, 403);
    }

    const isManager = profile.role === "admin" || profile.role === "education_manager";
    if (!isManager && profile.role !== "employee") {
      return reply({ error: "این حساب اجازه ورود به کلاس آموزشی را ندارد." }, 403);
    }

    // RLS limits this lookup to courses and sessions the signed-in user may access.
    const { data: session, error: sessionError } = await supabase
      .from("education_sessions")
      .select("id,course_id,status")
      .eq("id", sessionId)
      .maybeSingle();
    if (sessionError) return reply({ error: "دریافت اطلاعات جلسه انجام نشد." }, 500);
    if (!session) return reply({ error: "جلسه پیدا نشد یا دسترسی به آن مجاز نیست." }, 404);
    if (!["scheduled", "live"].includes(session.status)) {
      return reply({ error: "این جلسه در حال حاضر امکان ورود ندارد." }, 403);
    }

    if (!isManager) {
      const { data: enrollment, error: enrollmentError } = await supabase
        .from("education_enrollments")
        .select("id")
        .eq("session_id", session.id)
        .eq("user_id", user.id)
        .eq("status", "enrolled")
        .maybeSingle();
      if (enrollmentError) return reply({ error: "بررسی ثبت‌نام جلسه انجام نشد." }, 500);
      if (!enrollment) return reply({ error: "برای ورود به این کلاس ابتدا باید ثبت‌نام کنید." }, 403);
    }

    const roomName = `cm-education-${session.id}`;
    const participantName = typeof profile.display_name === "string" && profile.display_name.trim()
      ? profile.display_name.trim().slice(0, 80)
      : (user.email?.split("@")[0] || "کاربر");
    const accessToken = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: user.id,
      name: participantName,
      ttl: 600,
    });
    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const participantToken = await accessToken.toJwt();
    return reply({
      server_url: livekitUrl,
      participant_token: participantToken,
      room_name: roomName,
      expires_in: 600,
    });
  } catch {
    return reply({ error: "ساخت مجوز ورود به کلاس با خطا روبه‌رو شد." }, 500);
  }
});
