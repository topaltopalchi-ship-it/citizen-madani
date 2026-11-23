import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { UserPlus, Clock3, CheckCircle2, RefreshCw, Store } from 'lucide-react'
import { supabase } from './lib/supabase'

type PendingVendor = { user_id: string; email: string; status: string; booth_number: number | null; category: string; created_at: string }
export default function AdminVendorAccounts() {
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [booth,setBooth]=useState('1')
  const [category,setCategory]=useState('موادغذایی')
  const [items,setItems]=useState<PendingVendor[]>([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const load=async()=>{
    if(!supabase)return
    const {data,error}=await supabase.from('vendor_account_reviews').select('user_id,email,status,booth_number,category,created_at').eq('status','pending').order('created_at',{ascending:true})
    if(error)setError('دریافت غرفه‌داران در انتظار بررسی انجام نشد: '+error.message)
    else setItems((data||[]) as PendingVendor[])
  }
  useEffect(()=>{void load()},[])
  const create=async(e:FormEvent)=>{
    e.preventDefault()
    if(!supabase)return
    setBusy(true);setError('');setNotice('')
    try{
      const {data,error}=await supabase.functions.invoke('manage-vendor-accounts',{body:{action:'create',email,password,booth_number:Number(booth),category}})
      if(error)throw error
      if(data?.error)throw new Error(data.error)
      setEmail('');setPassword('');setNotice('حساب غرفه‌دار ساخته و به فهرست در انتظار بررسی اضافه شد.')
      await load()
    }catch(err){setError(err instanceof Error?err.message:'ساخت حساب انجام نشد.')}
    finally{setBusy(false)}
  }
  const approve=async(user_id:string)=>{
    if(!supabase)return
    setBusy(true);setError('');setNotice('')
    try{
      const {data,error}=await supabase.functions.invoke('manage-vendor-accounts',{body:{action:'approve',user_id}})
      if(error)throw error
      if(data?.error)throw new Error(data.error)
      setNotice('حساب غرفه‌دار تأیید شد و اجازه ورود به پنل را دارد.')
      await load()
    }catch(err){setError(err instanceof Error?err.message:'تأیید حساب انجام نشد.')}
    finally{setBusy(false)}
  }
  return <div className="admin-vendors">
    <section className="admin-vendor-create">
      <div className="admin-vendor-heading"><UserPlus/><div><h3>تعریف حساب غرفه‌دار</h3><p>ایمیل و رمز اولیه را شما تعیین می‌کنید؛ حساب ابتدا در انتظار بررسی می‌ماند.</p></div></div>
      <form onSubmit={create}>
        <label>ایمیل ورود غرفه‌دار</label><input type="email" dir="ltr" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="vendor@example.com"/>
        <label>رمز عبور اولیه (حداقل ۸ کاراکتر)</label><input type="password" dir="ltr" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="رمز عبور را تعیین کنید"/>
        <div className="admin-vendor-fields"><div><label>شماره غرفه</label><input type="number" min="1" required value={booth} onChange={e=>setBooth(e.target.value)}/></div><div><label>دسته‌بندی غرفه</label><select value={category} onChange={e=>setCategory(e.target.value)}><option>موادغذایی</option><option>لوازم خانگی</option><option>خدمات بیمه</option><option>خرید و فروش</option><option>سایر خدمات</option></select></div></div>
        <button className="primary-btn" disabled={busy}><UserPlus size={17}/>{busy?'در حال ثبت…':'ساخت حساب و ارسال به بررسی'}</button>
      </form>
      <p className="admin-vendor-security">رمز عبور فقط هنگام ساخت حساب به سرویس امن احراز هویت ارسال می‌شود و در فهرست مدیریت ذخیره یا نمایش داده نمی‌شود.</p>
    </section>
    <section className="admin-vendor-pending">
      <div className="admin-vendor-heading"><Clock3/><div><h3>غرفه‌داران در انتظار بررسی</h3><p>{items.length} حساب در صف تأیید</p></div><button className="refresh-btn" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div>
      {items.length===0?<div className="empty-state"><CheckCircle2/><strong>حساب غرفه‌داری در انتظار بررسی نیست.</strong></div>:items.map(item=><div className="admin-vendor-row" key={item.user_id}><div className="staff-icon"><Store/></div><div className="staff-details"><strong dir="ltr">{item.email}</strong><span>غرفه {item.booth_number??'—'} · {item.category||'بدون دسته‌بندی'}</span><small>{new Date(item.created_at).toLocaleDateString('fa-IR')}</small></div><button className="primary-btn approve-btn" disabled={busy} onClick={()=>void approve(item.user_id)}>تأیید حساب</button></div>)}
    </section>
    {(error||notice)&&<div className={error?'message error-message':'message success-message'}>{error||notice}</div>}
  </div>
}