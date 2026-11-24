import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { HeartHandshake, HandHeart, MessageCircle, PlusCircle, RefreshCw, ShieldCheck, Gift, Stethoscope, MapPin, Users, CheckCircle2, X, Send, BookHeart, Home, ArrowRight, FileText, Pill, Heart, Megaphone, Star } from 'lucide-react'
import { supabase } from './lib/supabase'

type RequestRow = {
 id:string; created_by:string; source:'employee'|'manager_campaign'; category:string; support_modes:string[];
 title:string; description:string; is_anonymous:boolean; contact_preference:string;
 status:'open'|'fulfilled'|'closed'|'published'; created_at:string
}
type ResponseRow = { id:string; request_id:string; responder_id:string; support_mode:string; message:string; created_at:string }
const categories:[string,string][]=[
 ['administrative_guidance','راهنمایی و پیگیری امور اداری'],
 ['rare_medicine','جست‌وجوی داروی کمیاب'],
 ['financial','کمک مالی و معیشتی'],
 ['spiritual','حمایت روحی و معنوی'],
 ['medical_support','کمک درمانی و سلامت'],
 ['family_support','حمایت خانوادگی'],
 ['donation_campaign','فراخوان امور خیرخواهانه'],
 ['other','سایر درخواست‌ها']
]
const modes:[string,string][]=[['information','کمک اطلاعاتی'],['material','کمک مادی'],['spiritual','حمایت معنوی'],['volunteer','همراهی و پیگیری']]
const catLabel=(v:string)=>categories.find(x=>x[0]===v)?.[1]||'درخواست همدلی'
const modeLabel=(v:string)=>modes.find(x=>x[0]===v)?.[1]||v
const dateLabel=(v:string)=>new Date(v).toLocaleDateString('fa-IR')
const statusLabel=(v:string)=>v==='fulfilled'?'کمک انجام شد':v==='closed'?'بسته‌شده':v==='published'?'فراخوان فعال':'در انتظار کمک'
export default function EmpathyCenter({userId,role}:{userId:string;role:string}){
 const [items,setItems]=useState<RequestRow[]>([])
 const [responses,setResponses]=useState<ResponseRow[]>([])
 const [tab,setTab]=useState<'all'|'mine'|'campaigns'>('all')
 const [categoryFilter,setCategoryFilter]=useState<string|null>(null)
 const [formOpen,setFormOpen]=useState(false)
 const [campaign,setCampaign]=useState(false)
 const [selected,setSelected]=useState<RequestRow|null>(null)
 const [replyOpen,setReplyOpen]=useState<string|null>(null)
 const [category,setCategory]=useState('administrative_guidance')
 const [title,setTitle]=useState('')
 const [description,setDescription]=useState('')
 const [anonymous,setAnonymous]=useState(false)
 const [contact,setContact]=useState('in_app')
 const [modesSelected,setModesSelected]=useState<string[]>(['information'])
 const [replyMode,setReplyMode]=useState('information')
 const [replyText,setReplyText]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const isAdmin=role==='admin'
 const load=useCallback(async()=>{
  if(!supabase)return
  setBusy(true)
  const {data,error:e}=await supabase.from('empathy_requests').select('*').order('created_at',{ascending:false}).limit(100)
  if(e)setError('بارگذاری درخواست‌ها انجام نشد. دوباره تلاش کنید.')
  else setItems((data||[]) as RequestRow[])
  setBusy(false)
 },[])
 useEffect(()=>{void load()},[load])
 const submit=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase)return
  if(title.trim().length<5||description.trim().length<10||modesSelected.length===0){setError('عنوان، شرح درخواست و حداقل یک نوع کمک را مشخص کنید.');return}
  setBusy(true);setError('');setNotice('')
  const {error:e2}=await supabase.from('empathy_requests').insert({
   created_by:userId,source:campaign?'manager_campaign':'employee',category,
   support_modes:modesSelected,title:title.trim(),description:description.trim(),
   is_anonymous:campaign?false:anonymous,contact_preference:contact,status:campaign?'published':'open'
  })
  if(e2)setError('ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید.')
  else{setNotice(campaign?'فراخوان مدیر با موفقیت منتشر شد.':'درخواست شما با موفقیت ثبت شد.');setTitle('');setDescription('');setFormOpen(false);setCampaign(false);setTab('all');await load()}
  setBusy(false)
 }
 const sendResponse=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!replyOpen)return
  if(replyText.trim().length<2){setError('پیام خود را بنویسید.');return}
  setBusy(true);setError('');setNotice('')
  const {error:e2}=await supabase.from('empathy_responses').insert({request_id:replyOpen,responder_id:userId,support_mode:replyMode,message:replyText.trim()})
  if(e2)setError('ارسال اعلام آمادگی انجام نشد.')
  else{setNotice('اعلام آمادگی شما ثبت شد. ثبت شد. ثبت‌کننده درخواست می‌تواند پیام شما را ببیند و برای هماهنگی با شما اقدام کند.');setReplyText('');setReplyOpen(null)}
  setBusy(false)
 }
 const loadResponses=async(item:RequestRow)=>{
  if(!supabase)return
  setSelected(item);setResponses([])
  const {data,error:e}=await supabase.from('empathy_responses').select('*').eq('request_id',item.id).order('created_at',{ascending:false})
  if(e){setError('نمایش اعلام آمادگی‌ها فقط برای ثبت‌کننده درخواست و مدیر مجاز است.');setSelected(null)}else setResponses((data||[]) as ResponseRow[])
 }
 const updateStatus=async(item:RequestRow,status:'fulfilled'|'closed')=>{
  if(!supabase||!isAdmin)return
  setBusy(true);const {error:e}=await supabase.from('empathy_requests').update({status}).eq('id',item.id)
  if(e)setError('تغییر وضعیت انجام نشد.');else{setNotice('وضعیت درخواست به‌روزرسانی شد.');await load()}
  setBusy(false)
 }
 const visible=items.filter(x=>(tab==='mine'?x.created_by===userId:tab==='campaigns'?x.source==='manager_campaign':x.status==='open'||x.status==='published')&&(!categoryFilter||x.category===categoryFilter))
 const toggleMode=(v:string)=>setModesSelected(old=>old.includes(v)?old.filter(x=>x!==v):[...old,v])
 return <section className="panel empathy-center empathy-design-reference">
  <header className="empathy-design-header"><button type="button" aria-label="بازگشت" onClick={()=>setTab('all')}><ArrowRight/></button><h2>همدلی</h2><button type="button" aria-label="خانه" onClick={()=>{setTab('all');setCategoryFilter(null);setFormOpen(false)}}><Home/></button></header>
  <div className="empathy-design-hero">
   <div className="empathy-heart-art"><HandHeart className="empathy-hands" size={100}/><span className="empathy-glow-heart">♥</span><HeartHandshake className="empathy-pulse" size={35}/></div>
   <h3>درخواست کمک یا اعلام آمادگی</h3>
   <p>هر همکار می‌تواند نیاز خود را ثبت کند<br/>و دیگران برای کمک اعلام آمادگی کنند.</p>
  </div>
  <div className="empathy-design-actions">
   <button className="empathy-request-action" onClick={()=>{setCampaign(false);setFormOpen(true);setError('')}}><PlusCircle/><span><b>ثبت درخواست کمک</b><small>(با نام یا گمنام)</small></span></button>
   <button className="empathy-volunteer-action" onClick={()=>{setTab('all');setCategoryFilter(null)}}><HandHeart/><span><b>اعلام آمادگی کمک</b><small>(اطلاعاتی، مالی، معنوی)</small></span></button>
  </div>
  <section className="empathy-category-panel">
   <h3>دسته‌بندی نیازها <Star size={19} fill="currentColor"/></h3>
   <div className="empathy-category-grid">
    <button className={categoryFilter==='administrative_guidance'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='administrative_guidance'?null:'administrative_guidance');setTab('all')}}><FileText/><b>امور اداری<br/>و پیگیری</b></button>
    <button className={categoryFilter==='rare_medicine'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='rare_medicine'?null:'rare_medicine');setTab('all')}}><Pill/><b>دارو و درمان</b></button>
    <button className={categoryFilter==='financial'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='financial'?null:'financial');setTab('all')}}><Heart/><b>کمک مالی<br/>و معیشتی</b></button>
    <button className={categoryFilter==='spiritual'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='spiritual'?null:'spiritual');setTab('all')}}><HeartHandshake/><b>حمایت معنوی</b></button>
    <button className={categoryFilter==='family_support'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='family_support'?null:'family_support');setTab('all')}}><Users/><b>حمایت خانوادگی</b></button>
    <button className={categoryFilter==='other'?'selected':''} onClick={()=>{setCategoryFilter(categoryFilter==='other'?null:'other');setTab('all')}}><HandHeart/><b>سایر موارد</b></button>
   </div>
  </section>
  <button className="empathy-manager-callout" onClick={()=>{if(isAdmin){setCampaign(true);setFormOpen(true);setError('')}else{setTab('campaigns');setCategoryFilter(null)}}}>
   <span className="empathy-megaphone"><Megaphone size={55}/></span>
   <span className="empathy-callout-copy"><b>فراخوان مدیر</b><small>کمک به همکار نیازمند</small><small>(تهیه جهیزیه و ...)</small></span>
   <span className="empathy-callout-arrow">←</span>
  </button>
  <div className="empathy-live-list">
   <div className="empathy-list-head"><div><h3>{categoryFilter?'درخواست‌های این دسته':'درخواست‌ها و فراخوان‌ها'}</h3><p>با حفظ احترام و محرمانگی، کنار هم باشیم.</p></div><button onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> به‌روزرسانی</button></div>
   <div className="empathy-tabs"><button className={tab==='all'?'active':''} onClick={()=>setTab('all')}>درخواست‌های همکاران</button><button className={tab==='campaigns'?'active':''} onClick={()=>setTab('campaigns')}>فراخوان‌های مدیر</button><button className={tab==='mine'?'active':''} onClick={()=>setTab('mine')}>درخواست‌های من</button><button onClick={()=>setCategoryFilter(null)}>همه دسته‌ها</button></div>
  {error&&<div className="empathy-message error">{error}</div>}{notice&&<div className="empathy-message success">{notice}</div>}
  {formOpen&&<form className="empathy-form" onSubmit={submit}>
   <div className="empathy-form-title"><div><h3>{campaign?'انتشار فراخوان رسمی مدیر':'ثبت درخواست همدلی'}</h3><p>{campaign?'این فراخوان با نام مدیریت سامانه برای همه همکاران نمایش داده می‌شود.':'درخواستت را روشن و بدون درج اطلاعات حساس دیگران توضیح بده.'}</p></div><button type="button" className="empathy-close" onClick={()=>setFormOpen(false)}><X/></button></div>
   <label>موضوع درخواست<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
   <label>عنوان کوتاه<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثلاً: نیاز به راهنمایی برای پیگیری یک کار اداری" required maxLength={160}/></label>
   <label>شرح درخواست<textarea rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="چه کمکی لازم داری؟ اطلاعات لازم برای همکاری را بنویس..." required/></label>
   <div className="empathy-label">چه نوع کمکی نیاز است؟</div><div className="empathy-checks">{modes.map(([v,l])=><label key={v}><input type="checkbox" checked={modesSelected.includes(v)} onChange={()=>toggleMode(v)}/>{l}</label>)}</div>
   {!campaign&&<><label className="empathy-anon"><input type="checkbox" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)}/><span><b>نمایش درخواست به‌صورت گمنام</b><small>نام شما در فهرست عمومی دیده نمی‌شود.</small></span></label><label>روش هماهنگی<select value={contact} onChange={e=>setContact(e.target.value)}><option value="in_app">هماهنگی از طریق پیام داخل سامانه</option><option value="manager">هماهنگی محرمانه از طریق مدیر</option></select></label></>}
   <div className="empathy-privacy"><ShieldCheck size={18}/> اطلاعات تماس، شماره حساب و اطلاعات پزشکی حساس را در متن عمومی ننویسید. هماهنگی کمک مالی یا درمانی باید خصوصی انجام شود.</div>
   <div className="empathy-form-actions"><button disabled={busy} type="submit">{busy?'در حال ثبت...':campaign?'انتشار فراخوان':'ثبت درخواست'}</button><button type="button" className="secondary" onClick={()=>setFormOpen(false)}>انصراف</button></div>
  </form>}
  <div className="empathy-list-head"><div><h3>درخواست‌ها و فراخوان‌ها</h3><p>با حفظ احترام و محرمانگی، کنار هم باشیم.</p></div><button onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> به‌روزرسانی</button></div>
  <div className="empathy-tabs"><button className={tab==='all'?'active':''} onClick={()=>setTab('all')}>درخواست‌های همکاران</button><button className={tab==='campaigns'?'active':''} onClick={()=>setTab('campaigns')}>فراخوان‌های مدیر</button><button className={tab==='mine'?'active':''} onClick={()=>setTab('mine')}>درخواست‌های من</button></div>
  {visible.length===0?<div className="empathy-empty"><BookHeart size={35}/><b>در حال حاضر موردی برای نمایش نیست</b><span>با ثبت اولین درخواست یا فراخوان، اینجا را با همدلی پر می‌کنیم.</span></div>:<div className="empathy-cards">{visible.map(item=><article className="empathy-card" key={item.id}>
   <div className="empathy-card-top"><span className={item.source==='manager_campaign'?'campaign-tag':'request-tag'}>{item.source==='manager_campaign'?'فراخوان مدیریت سامانه':'درخواست همکار'}</span><small>{dateLabel(item.created_at)} · {item.is_anonymous?'همکار گمنام':item.source==='manager_campaign'?'مدیریت سامانه':'همکار مدنی'}</small></div>
   <span className="empathy-category">{catLabel(item.category)}</span><span className={'empathy-status '+(item.status==='fulfilled'?'done':item.status==='closed'?'closed':'active')}>{statusLabel(item.status)}</span><h4>{item.title}</h4><p className="empathy-description">{item.description}</p>
   <div className="empathy-mode-tags">{item.support_modes.map(m=><span key={m}>{modeLabel(m)}</span>)}</div>
   <div className="empathy-card-actions">{(item.created_by===userId||isAdmin)&&<button onClick={()=>void loadResponses(item)}><MessageCircle size={16}/> مشاهده اعلام آمادگی‌ها</button>}{item.created_by!==userId&&(item.status==='open'||item.status==='published')&&<button className="empathy-help-btn" onClick={()=>{setReplyOpen(item.id);setError('')}}><HandHeart size={16}/> می‌خواهم کمک کنم</button>}</div>
   {isAdmin&&item.status!=='closed'&&<div className="empathy-admin-actions"><button onClick={()=>void updateStatus(item,'fulfilled')} disabled={busy}>اعلام انجام کمک</button><button onClick={()=>void updateStatus(item,'closed')} disabled={busy}>بستن درخواست</button></div>}
  </article>)}</div>}
  {replyOpen&&<form className="empathy-reply" onSubmit={sendResponse}><h3>اعلام آمادگی برای کمک</h3><label>نوع کمک<select value={replyMode} onChange={e=>setReplyMode(e.target.value)}>{modes.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>پیام شما<textarea rows={3} value={replyText} onChange={e=>setReplyText(e.target.value)} placeholder="مثلاً: می‌توانم مسیر اداری را توضیح بدهم یا برای تهیه دارو راهنمایی کنم..." required/></label><div className="empathy-privacy"><ShieldCheck size={17}/> پیام شما فقط برای ثبت‌کننده درخواست و مدیران مجاز قابل مشاهده است.</div><div className="empathy-form-actions"><button disabled={busy} type="submit"><Send size={16}/> ارسال اعلام آمادگی</button><button type="button" className="secondary" onClick={()=>setReplyOpen(null)}>انصراف</button></div></form>}
  {selected&&<div className="empathy-response-panel"><div className="empathy-form-title"><h3>اعلام آمادگی‌های ثبت‌شده</h3><button className="empathy-close" onClick={()=>setSelected(null)}><X/></button></div>{responses.length===0?<p>هنوز اعلام آمادگی برای این درخواست ثبت نشده است.</p>:responses.map(r=><div className="empathy-response" key={r.id}><b>{modeLabel(r.support_mode)}</b><p>{r.message}</p><small>{dateLabel(r.created_at)}</small></div>)}</div>}
  <div className="empathy-guidance"><ShieldCheck size={18}/><span>برای حفظ حریم خصوصی، کمک‌های مالی، شماره تماس و اطلاعات درمانی از طریق پیام عمومی مبادله نمی‌شود. این بخش محل اعلام نیاز و آمادگی است؛ هماهنگی نهایی باید با رضایت طرفین و در مسیر امن انجام شود.</span></div>
 </div>
 </section>
}
