import { useCallback, useEffect, useState } from 'react'
import { LogOut, RefreshCw, Send, Headphones, MessageSquareText } from 'lucide-react'
import { supabase } from './lib/supabase'

type Complaint = { id:string; employee_id:string; message:string; audio_path:string|null; created_at:string }
type Reply = { id:string; complaint_id:string; employee_id:string; responder_id:string; message:string; created_at:string }
export default function HospitalPresidentComplaints({userId,onExit}:{userId:string;onExit?:()=>void}){
 const [items,setItems]=useState<Complaint[]>([])
 const [replies,setReplies]=useState<Reply[]>([])
 const [audioUrls,setAudioUrls]=useState<Record<string,string>>({})
 const [drafts,setDrafts]=useState<Record<string,string>>({})
 const [busy,setBusy]=useState(false)
 const [sending,setSending]=useState('')
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  const client=supabase
  setBusy(true);setError('')
  try{
   const [{data:complaints,error:complaintError},{data:replyRows,error:replyError}]=await Promise.all([
    client.from('employee_complaints').select('id,employee_id,message,audio_path,created_at').order('created_at',{ascending:false}).limit(200),
    client.from('employee_complaint_replies').select('*').order('created_at',{ascending:true})
   ])
   if(complaintError)throw complaintError;if(replyError)throw replyError
   const rows=(complaints||[]) as Complaint[];setItems(rows);setReplies((replyRows||[]) as Reply[])
   const paths=rows.filter(x=>x.audio_path).map(x=>x.audio_path as string)
   const signed=await Promise.all(paths.map(async path=>{const {data,error}=await client.storage.from('employee-complaint-audio').createSignedUrl(path,3600);return error?null:[path,data.signedUrl] as const}))
   setAudioUrls(Object.fromEntries(signed.filter((x):x is readonly [string,string]=>!!x)))
  }catch(e){setError(e instanceof Error?e.message:'دریافت پیام‌های درد دل انجام نشد.')}
  finally{setBusy(false)}
 },[])
 useEffect(()=>{void load()},[load])
 const sendReply=async(item:Complaint)=>{
  if(!supabase)return
  const message=(drafts[item.id]||'').trim();if(message.length<2){setError('متن پاسخ را وارد کنید.');return}
  setSending(item.id);setError('');setNotice('')
  const {error}=await supabase.from('employee_complaint_replies').insert({complaint_id:item.id,employee_id:item.employee_id,responder_id:userId,message})
  if(error)setError(error.message||'ارسال پاسخ انجام نشد.')
  else{setDrafts(old=>({...old,[item.id]:''}));setNotice('پاسخ برای ثبت‌کننده این درد دل ارسال شد.');await load()}
  setSending('')
 }
 return <main className="vendor-shell president-complaints-shell" dir="rtl">
  <header className="vendor-top"><div><MessageSquareText/><span>درد دل کارکنان · رئیس بیمارستان</span></div><button className="logout" onClick={async()=>{await supabase?.auth.signOut();onExit?.()}}><LogOut size={17}/> خروج</button></header>
  <section className="vendor-card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2>پیام‌های کارکنان</h2><p>پیام‌های متنی و صوتی را بررسی کنید و در صورت نیاز پاسخ دهید.</p></div><button type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> تازه‌سازی</button></div>
   {error&&<p className="vendor-error" role="alert">{error}</p>}{notice&&<p className="vendor-note" role="status">{notice}</p>}
   {busy&&!items.length?<p>در حال دریافت پیام‌ها…</p>:!items.length?<p className="empty">هنوز پیامی ثبت نشده است.</p>:<div className="president-complaint-list">
    {items.map(item=><article key={item.id} className="vendor-card" style={{marginTop:16}}>
     <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><strong>{item.audio_path?'پیام صوتی':'پیام متنی'}</strong><small>{new Date(item.created_at).toLocaleString('fa-IR')}</small></div>
     <p><small>شناسه فرستنده: {item.employee_id}</small></p>
     {item.message&&item.message!=='پیام صوتی'&&<p style={{whiteSpace:'pre-wrap'}}>{item.message}</p>}
     {item.audio_path&&(audioUrls[item.audio_path]?<audio controls preload="none" style={{width:'100%'}} src={audioUrls[item.audio_path]}/>:<p>در حال آماده‌سازی فایل صوتی یا دسترسی به آن ممکن نیست.</p>)}
     <div style={{marginTop:14,borderTop:'1px solid #ddd',paddingTop:12}}>
      <strong>پاسخ رئیس بیمارستان</strong>
      {replies.filter(x=>x.complaint_id===item.id).map(reply=><p key={reply.id} style={{whiteSpace:'pre-wrap',background:'#f3f7f6',padding:10,borderRadius:10}}>{reply.message}<small style={{display:'block',marginTop:6}}>{new Date(reply.created_at).toLocaleString('fa-IR')}</small></p>)}
      <textarea rows={3} value={drafts[item.id]||''} onChange={e=>setDrafts(old=>({...old,[item.id]:e.target.value}))} placeholder="پاسخ خود را برای کارمند بنویسید…" style={{width:'100%',marginTop:8}}/>
      <button type="button" disabled={sending===item.id||!(drafts[item.id]||'').trim()} onClick={()=>void sendReply(item)}><Send size={16}/>{sending===item.id?'در حال ارسال…':'ارسال پاسخ'}</button>
     </div>
    </article>)}
   </div>}
  </section>
 </main>
}
