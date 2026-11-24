import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { "Content-Type": "application/json" } });
  }
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return new Response(JSON.stringify({ error: "ورود مدیر الزامی است." }), { status: 401 });

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return new Response(JSON.stringify({ error: "نشست معتبر نیست." }), { status: 401 });

    const adminClient = createClient(url, serviceKey);
    const { data: adminProfile, error: adminProfileError } = await adminClient
      .from("employee_profiles").select("role,is_active").eq("id", userData.user.id).maybeSingle();
    if (adminProfileError || adminProfile?.role !== "admin" || !adminProfile.is_active) {
      return new Response(JSON.stringify({ error: "فقط مدیر فعال سامانه اجازه حذف حساب دارد." }), { status: 403 });
    }

    const body = await req.json();
    const targetId = typeof body.user_id === "string" ? body.user_id : "";
    if (!targetId || targetId === userData.user.id) {
      return new Response(JSON.stringify({ error: "شناسه کارمند نامعتبر است." }), { status: 400 });
    }

    const { data: target, error: targetError } = await adminClient
      .from("employee_profiles").select("id,role").eq("id", targetId).maybeSingle();
    if (targetError || !target || target.role !== "employee") {
      return new Response(JSON.stringify({ error: "فقط حساب کارمند قابل حذف است." }), { status: 404 });
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
    if (deleteError) throw deleteError;
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "حذف حساب انجام نشد." }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
