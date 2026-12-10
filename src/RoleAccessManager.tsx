import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, RefreshCw, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { supabase } from './lib/supabase'

type AccessRole = 'vendor' | 'welfare_manager' | 'hospital_management' | 'hospital_president' | 'education_manager'
type AccessItem = { email:string; role:AccessRole; is_active:boolean; booth_number:number|null; category:string; created_at:string }
const roleLabels:Record<AccessRole,string> = {
  vendor:'غرفه‌دار',
  welfare_manager:'مسئول امور رفاهی',
  hospital_management:'مدیریت بیمارستان',
  hospital_president:'ریاست بیمارستان',
  education_manager:'مسئول آموزش',
}
const categories=['موادغذایی','لوازم خانگی','خدمات بیمه','پوشاک','خدمات','سایر']

export default function RoleAccessManager(){
 const [items,setItems]=useState<AccessItem[]>([])
 const [email,setEmail]=useState('')
 const [role,setRole]=useState<AccessRole>('vendor')
 const [booth,setBooth]=useState('')
 const [category,setCategory]=useState(categories[0])
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const load=async()=>{
  if(!supabase)return
  const {data,error}=await supabase.from('role_email_access').select('email,role,is_active,booth_number,category,created_at').order('created_at',{ascending:false})
  if(error){setError('دریافت فهرست دسترسی‌ها انجام نشد: '+error.message);return}
  setItems((data||[]) as AccessItem[])
 }
 useEffect(()=>{void load()},[])
 const save=async(e:FormEvent)=>{
  e.preventDefault()
  if(!supabase)return
  const normalized=email.trim().toLowerCase()
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)){setError('ایمیل معتبر وارد کنید.');return}
  const boothNumber=Number(booth)
  if(role==='vendor'&&(!Number.isInteger(boothNumber)||boothNumber<1)){setError('برای غرفه‌دار شماره غرفه معتبر وارد کنید.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const {data:{user},error:userError}=await supabase.auth.getUser()
   if(userError||!user)throw new Error('نشست مدیر معتبر نیست؛ دوباره وارد شوید.')
   const payload={email:normalized,role,is_active:true,booth_number:role==='vendor'?boothNumber:null,category:role==='vendor'?category:'',created_by:user.id,updated_at:new Date().toISOString()}
   const {error:saveError}=await supabase.from('role_email_access').upsert(payload,{onConflict:'email'})
   if(saveError)throw saveError
   setNotice('ایمیل مجاز ثبت شد. اگر حساب قبلاً ساخته شده باشد، نقش آن بلافاصله اعمال می‌شود؛ در غیر این صورت هنگام ایجاد حساب اعمال خواهد شد.')
   setEmail('');setBooth('')
   await load()
  }catch(e){setError(e instanceof Error?e.message:'ثبت دسترسی انجام نشد.')}
  finally{setBusy(false)}
 }
 const toggle=async(item:AccessItem)=>{
  if(!supabase)return
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('role_email_access').update({is_active:!item.is_active,updated_at:new Date().toISOString()}).eq('email',item.email)
  if(error)setError('تغییر وضعیت دسترسی انجام نشد: '+error.message)
  else{setNotice(item.is_active?'دسترسی این ایمیل غیرفعال شد.':'دسترسی این ایمیل فعال شد.');await load()}
  setBusy(false)
 }
 const remove=async(item:AccessItem)=>{
  if(!supabase||!window.confirm('دسترسی این ایمیل حذف شود؟ حساب آن در صورت وجود غیرفعال می‌شود.'))return
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('role_email_access').delete().eq('email',item.email)
  if(error)setError('حذف دسترسی انجام نشد: '+error.message)
  else{setNotice('دسترسی ایمیل حذف شد و حساب مرتبط غیرفعال شد.');await load()}
  setBusy(false)
 }
 return <section className="admin-vendor-pending">
  <div className="admin-vendor-heading"><ShieldCheck/><div><h3>مدیریت دسترسی کاربران ویژه</h3><p>ایمیل حسابی را که قبلاً در Supabase ساخته‌اید انتخاب کنید و نقش و دسترسی آن را تعیین کنید</p></div><button type="button" className="refresh-btn" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div>
  <form onSubmit={save} className="admin-vendor-fields">
   <div><label>ایمیل کاربر</label><input type="email" dir="ltr" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></div>
   <div><label>نوع دسترسی</label><select value={role} onChange={e=>setRole(e.target.value as AccessRole)}>{Object.entries(roleLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
   {role==='vendor'&&<><div><label>شماره غرفه</label><input type="number" min="1" required value={booth} onChange={e=>setBooth(e.target.value)} placeholder="مثلاً ۱۲"/></div><div><label>دسته‌بندی غرفه</label><select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></div></>}
   <button className="primary-btn" disabled={busy}><UserPlus size={17}/> ثبت ایمیل و اعطای دسترسی</button>
  </form>
  <p className="vendor-note">ابتدا حساب ایمیل را در بخش Authentication سامانه Supabase ایجاد کنید. سپس همین ایمیل را اینجا ثبت و نقش مناسب، از جمله «مسئول آموزش»، را فعال کنید. مسئول آموزش از طریق همین فهرست دسترسی‌ها مدیریت می‌شود.</p>
  <div className="admin-vendor-list">{items.length===0?<div className="empty-state"><CheckCircle2/><strong>هنوز ایمیلی ثبت نشده است.</strong></div>:items.map(item=><div className="admin-vendor-row" key={item.email}><div className="staff-details"><strong dir="ltr">{item.email}</strong><small>{roleLabels[item.role]}{item.role==='vendor'?' · غرفه '+item.booth_number+' · '+item.category:''}</small><small>{item.is_active?'دسترسی فعال':'دسترسی غیرفعال'}</small></div><button type="button" className="refresh-btn" disabled={busy} onClick={()=>void toggle(item)}>{item.is_active?'غیرفعال‌سازی':'فعال‌سازی'}</button><button type="button" className="refresh-btn" disabled={busy} onClick={()=>void remove(item)} aria-label="حذف دسترسی"><Trash2 size={16}/></button></div>)}</div>
  {(error||notice)&&<div className={error?'message error-message':'message success-message'}>{error||notice}</div>}
 </section>
}
