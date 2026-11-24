import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status, headers:{...cors, "Content-Type":"application/json"}});
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (req.method !== "POST") return reply({error:"Method not allowed"},405);
  try {
    const url=Deno.env.get("SUPABASE_URL") ?? "";
    const anon=Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authorization=req.headers.get("Authorization") ?? "";
    if (!url || !anon || !service || !authorization) return reply({error:"تنظیمات امن سرور ناقص است."},500);
    const callerClient=createClient(url,anon,{global:{headers:{Authorization:authorization}}});
    const token=authorization.replace(/^Bearer\s+/i,"");
    const {data:{user},error:authError}=await callerClient.auth.getUser(token);
    if (authError || !user) return reply({error:"ابتدا وارد حساب شوید."},401);
    if ((user.email ?? "").toLowerCase() !== "madaniref@gmail.com") return reply({error:"این ایمیل مجاز به ورود به پنل امور رفاهی نیست."},403);
    if (!user.email_confirmed_at) return reply({error:"ابتدا ایمیل اختصاصی را تأیید کنید."},403);
    const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
    const {data:existing,error:readError}=await admin.from("employee_profiles").select("id,role").eq("id",user.id).maybeSingle();
    if (readError) return reply({error:readError.message},500);
    if (existing && existing.role !== "welfare_manager") return reply({error:"این حساب قبلاً با نقش دیگری تعریف شده و قابل تبدیل نیست."},403);
    const {error:upsertError}=await admin.from("employee_profiles").upsert({
      id:user.id, display_name:"مسئول امور رفاهی", role:"welfare_manager", is_active:true,
      first_name:"مسئول", last_name:"امور رفاهی", department:"امور رفاهی", job_title:"مسئول امور رفاهی"
    },{onConflict:"id"});
    if (upsertError) return reply({error:upsertError.message},500);
    return reply({ok:true});
  } catch (error) {
    return reply({error:error instanceof Error ? error.message : "خطای داخلی سرور"},500);
  }
});