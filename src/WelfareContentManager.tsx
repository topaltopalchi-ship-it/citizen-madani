import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Newspaper, Wallet, Send, Eye, EyeOff, Trash2, RefreshCw } from 'lucide-react'

type ContentItem = { id:string; title:string; body:string; category:string; priority:string; is_published:boolean; published_at:string|null; created_at:string }
const categories = ['اخبار بیمارستان','حقوق و کارانه']

export default function WelfareContentManager(){
 const [items,setItems]=useState<ContentItem[]>([])
 const [category,setCategory]=useState(categories[0])
 const [title,setTitle]=useState('')
 const [body,setBody]=useState('')
 const [priority,setPriority]=useState('normal')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  const {data,error}=await supabase.from('announcements').select('id,title,body,category,priority,is_published,published_at,created_at').in('category',categories).order('created_at',{ascending:false})
  if(error)setError('دریافت مطالب انجام نشد: '+error.message)
  else setItems((data||[]) as ContentItem[])
 },[])
 useEffect(()=>{void load()},[load])
 const add=async(e:FormEvent)=>{
  e.preventDefault()
  if(!supabase||!title.trim()||!body.trim())return
  setBusy(true);setError('');setNotice('')
  const {data:{user}}=await supabase.auth.getUser()
  const {error}=await supabase.from('announcements').insert({title:title.trim(),body:body.trim(),category,priority,is_published:true,published_at:new Date().toISOString(),created_by:user?.id})
  if(error)setError('انتشار مطلب انجام نشد: '+error.message)
  else{setTitle('');setBody('');setPriority('normal');setNotice('مطلب منتشر شد و برای کارکنان قابل مشاهده است.');await load()}
  setBusy(false)
 }
 const toggle=async(item:ContentItem)=>{
  if(!supabase)return
  setBusy(true);setError('');setNotice('')
  const next=!item.is_published
  const {error}=await supabase.from('announcements').update({is_published:next,published_at:next?new Date().toISOString():null}).eq('id',item.id)
  if(error)setError('تغییر وضعیت مطلب انجام نشد: '+error.message)
  else{setNotice(next?'مطلب منتشر شد.':'مطلب از دید کارکنان پنهان شد.');await load()}
  setBusy(false)
 }
 const edit=async(item:ContentItem)=>{
  if(!supabase)return
  const nextTitle=window.prompt('عنوان مطلب را ویرایش کنید:',item.title)
  if(nextTitle===null)return
  const nextBody=window.prompt('متن مطلب را ویرایش کنید:',item.body)
  if(nextBody===null)return
  if(!nextTitle.trim()||!nextBody.trim()){setError('عنوان و متن مطلب نمی‌توانند خالی باشند.');return}
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('announcements').update({title:nextTitle.trim(),body:nextBody.trim()}).eq('id',item.id)
  if(error)setError('ویرایش مطلب انجام نشد: '+error.message)
  else{setNotice('مطلب ویرایش شد.');await load()}
  setBusy(false)
 }
 const remove=async(item:ContentItem)=>{
  if(!supabase||!window.confirm('این مطلب برای همیشه حذف شود؟'))return
  setBusy(true);setError('')
  const {error}=await supabase.from('announcements').delete().eq('id',item.id)
  if(error)setError('حذف مطلب انجام نشد: '+error.message)
  else{setNotice('مطلب حذف شد.');await load()}
  setBusy(false)
 }
 return <section className="vendor-card welfare-content-manager" dir="rtl">
  <div className="vendor-content-heading"><div><Newspaper/><h2>مدیریت اخبار بیمارستان و حقوق و کارانه</h2></div><button type="button" className="refresh-btn" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div>
  <p>مطالب این دو بخش را ثبت و منتشر کنید. مطالب منتشرشده برای کارکنان قابل مشاهده‌اند؛ اطلاعات شخصی حقوق و فیش انفرادی را در این قسمت قرار ندهید.</p>
  <form onSubmit={add}>
   <label>بخش انتشار</label><select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(x=><option key={x}>{x}</option>)}</select>
   <label>عنوان مطلب</label><input value={title} onChange={e=>setTitle(e.target.value)} required placeholder="عنوان خبر یا اطلاعیه"/>
   <label>متن مطلب</label><textarea rows={5} value={body} onChange={e=>setBody(e.target.value)} required placeholder="متن کامل خبر یا اطلاعیه را بنویسید..."/>
   <label>اهمیت</label><select value={priority} onChange={e=>setPriority(e.target.value)}><option value="normal">عادی</option><option value="important">مهم</option></select>
   <button type="submit" disabled={busy}><Send size={16}/>{busy?'در حال انتشار…':'انتشار مطلب'}</button>
  </form>
  <h3>مطالب ثبت‌شده ({items.length})</h3>
  {items.length===0?<p>هنوز مطلبی ثبت نشده است.</p>:items.map(item=><article className="welfare-content-row" key={item.id}>
   <div><small>{item.category} · {item.priority==='important'?'مهم':'عادی'} · {new Date(item.created_at).toLocaleDateString('fa-IR')}</small><strong>{item.title}</strong><p>{item.body}</p><span>{item.is_published?'منتشرشده':'پیش‌نویس / پنهان'}</span></div>
   <button type="button" disabled={busy} onClick={()=>void edit(item)} title="ویرایش مطلب">ویرایش</button>
   <button type="button" disabled={busy} onClick={()=>void toggle(item)} title={item.is_published?'پنهان‌کردن':'انتشار'}>{item.is_published?<EyeOff size={17}/>:<Eye size={17}/>}</button>
   <button type="button" disabled={busy} onClick={()=>void remove(item)} title="حذف"><Trash2 size={17}/></button>
  </article>)}
  {(error||notice)&&<p className={error?'vendor-error':'vendor-note'}>{error||notice}</p>}
 </section>
}
