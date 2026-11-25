import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Missing Supabase server environment configuration.");
      return reply({ error: "تنظیمات سرویس ثبت‌نام کامل نیست. با مدیر سامانه تماس بگیرید." }, 500);
    }

    const body = await req.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      return reply({ error: "آدرس ایمیل معتبر نیست." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return reply({ error: "رمز عبور باید حداقل ۸ و حداکثر ۱۲۸ نویسه باشد." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Do not let employee self-signup overwrite an account reserved for another role.
    const { data: access, error: accessError } = await admin
      .from("role_email_access")
      .select("role,is_active")
      .eq("email", email)
      .maybeSingle();

    if (accessError) {
      console.error("Employee access lookup failed:", accessError.message);
      return reply({ error: "بررسی مجوز این ایمیل انجام نشد. کمی بعد دوباره تلاش کنید." }, 500);
    }
    if (access && (!access.is_active || access.role !== "employee")) {
      return reply({ error: "این ایمیل برای ثبت‌نام عادی کارکنان مجاز نیست. از پنل مربوط به نقش خود استفاده کنید." }, 403);
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { account_type: "employee" },
    });

    if (error) {
      console.error("Employee signup failed:", error.message);
      const message = /already|registered|exists/i.test(error.message)
        ? "برای این ایمیل قبلاً حساب ساخته شده است. از بخش ورود کارکنان وارد شوید."
        : "ساخت حساب انجام نشد. اطلاعات را بررسی کنید و دوباره تلاش کنید.";
      return reply({ error: message }, 400);
    }

    if (!data.user) {
      return reply({ error: "ساخت حساب کامل نشد. دوباره تلاش کنید." }, 500);
    }

    const displayName = email.split("@")[0] || "کارمند";
    const { error: profileError } = await admin.from("employee_profiles").upsert({
      id: data.user.id,
      display_name: displayName,
      role: "employee",
      is_active: true,
    }, { onConflict: "id" });

    if (profileError) {
      console.error("Employee profile provisioning failed:", profileError.message);
      return reply({
        error: "حساب ساخته شد، اما ایجاد پروفایل کامل نشد. لطفاً با مدیر سامانه تماس بگیرید.",
      }, 500);
    }

    return reply({ ok: true });
  } catch (error) {
    console.error("Unexpected employee signup error:", error);
    return reply({ error: "خطای داخلی سرویس ثبت‌نام. کمی بعد دوباره تلاش کنید." }, 500);
  }
});
