import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")??"",secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",auth=req.headers.get("Authorization")??"";
  if(!auth||!anon||!secret)return reply({error:"تنظیمات امن سرور ناقص است."},500);
  const callerClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
  const token=auth.replace(/^Bearer\s+/i,"");
  const {data:{user:caller},error:authError}=await callerClient.auth.getUser(token);
  if(authError||!caller)return reply({error:"دسترسی غیرمجاز."},401);
  const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:profile}=await admin.from("employee_profiles").select("role,is_active").eq("id",caller.id).maybeSingle();
  if(profile?.role!=="admin"||profile.is_active!==true||caller.email?.toLowerCase()!=="tabrizlialtay@gmail.com"||!caller.email_confirmed_at)return reply({error:"فقط مدیر اصلیِ فعال و تأییدشده مجاز است."},403);
  const body=await req.json();
  if(body.action!=="approve")return reply({error:"عملیات ناشناخته است."},400);
  const id=String(body.user_id??""),booth=Number(body.booth_number),category=String(body.category??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(id)||!Number.isInteger(booth)||booth<1||!category)return reply({error:"شماره غرفه یا دسته‌بندی معتبر نیست."},400);
  const {data:review,error:reviewError}=await admin.from("vendor_account_reviews").select("user_id,status").eq("user_id",id).maybeSingle();
  if(reviewError)return reply({error:reviewError.message},500);
  if(!review||review.status!=="pending")return reply({error:"درخواست در انتظار بررسی پیدا نشد."},404);
  const {error:profileError}=await admin.from("vendor_profiles").upsert({user_id:id,shop_name:"غرفه "+booth,description:"",contact_phone:"",workplace:"",booth_number:booth,category,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(profileError)return reply({error:"اختصاص غرفه ناموفق بود: "+profileError.message},500);
  const {error:updateError}=await admin.from("vendor_account_reviews").update({status:"approved",booth_number:booth,category,reviewed_at:new Date().toISOString(),reviewed_by:caller.id}).eq("user_id",id).eq("status","pending");
  if(updateError)return reply({error:"غرفه ساخته شد اما تأیید نهایی ناموفق بود: "+updateError.message},500);
  const {error:roleError}=await admin.from("employee_profiles").update({role:"vendor",is_active:true}).eq("id",id).neq("role","admin");
  if(roleError)return reply({error:"غرفه تأیید شد اما فعال‌سازی نقش ناموفق بود: "+roleError.message},500);
  return reply({ok:true});
 }catch(e){return reply({error:e instanceof Error?e.message:"خطای داخلی"},500);}
});
