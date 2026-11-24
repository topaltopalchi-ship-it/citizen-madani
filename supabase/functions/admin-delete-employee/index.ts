import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "ورود مدیر الزامی است." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "تنظیمات سرور کامل نیست." }, 500);

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "نشست معتبر نیست." }, 401);

    const adminClient = createClient(url, serviceKey);
    const { data: adminProfile, error: adminProfileError } = await adminClient
      .from("employee_profiles").select("role,is_active").eq("id", userData.user.id).maybeSingle();
    if (adminProfileError || adminProfile?.role !== "admin" || !adminProfile.is_active) {
      return json({ error: "فقط مدیر فعال سامانه اجازه حذف حساب دارد." }, 403);
    }

    const body = await req.json();
    const targetId = typeof body.user_id === "string" ? body.user_id : "";
    if (!targetId || targetId === userData.user.id) return json({ error: "شناسه کارمند نامعتبر است." }, 400);

    const { data: target, error: targetError } = await adminClient
      .from("employee_profiles").select("id,role").eq("id", targetId).maybeSingle();
    if (targetError || !target || target.role !== "employee") {
      return json({ error: "فقط حساب کارمند قابل حذف است." }, 404);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
    if (deleteError) throw deleteError;
    return json({ success: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "حذف حساب انجام نشد." }, 500);
  }
});
