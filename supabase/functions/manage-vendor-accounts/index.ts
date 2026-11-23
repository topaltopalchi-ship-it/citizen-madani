import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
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
  const {data:profile}=await admin.from("employee_profiles").select("role").eq("id",caller.id).maybeSingle();
  if(profile?.role!=="admin")return reply({error:"فقط مدیر مجاز است."},403);
  const body=await req.json();
  if(body.action==="create"){
   const email=String(body.email??"").trim().toLowerCase(),password=String(body.password??""),booth=Number(body.booth_number),category=String(body.category??"").trim();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||!Number.isInteger(booth)||booth<1)return reply({error:"اطلاعات ایمیل، رمز یا شماره غرفه معتبر نیست."},400);
   const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{account_type:"vendor"}});
   if(error||!data.user)return reply({error:error?.message??"ساخت حساب ناموفق بود."},400);
   const id=data.user.id;
   const {error:vp}=await admin.from("vendor_profiles").insert({user_id:id});
   if(vp){await admin.auth.admin.deleteUser(id);return reply({error:vp.message},500);}
   const {error:queue}=await admin.from("vendor_account_reviews").insert({user_id:id,email,booth_number:booth,category,status:"pending"});
   if(queue){await admin.from("vendor_profiles").delete().eq("user_id",id);await admin.auth.admin.deleteUser(id);return reply({error:queue.message},500);}
   return reply({ok:true});
  }
  if(body.action==="approve"){
   const id=String(body.user_id??"");
   const {data,error}=await admin.from("vendor_account_reviews").update({status:"approved",reviewed_at:new Date().toISOString(),reviewed_by:caller.id}).eq("user_id",id).eq("status","pending").select("user_id").maybeSingle();
   if(error)return reply({error:error.message},500);
   if(!data)return reply({error:"حساب در انتظار بررسی پیدا نشد."},404);
   return reply({ok:true});
  }
  return reply({error:"عملیات ناشناخته است."},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"خطای داخلی"},500);}
});