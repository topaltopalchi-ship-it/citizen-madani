import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { supabase } from './lib/supabase'
type Reply={id:string;message:string;created_at:string}
export default function EmployeeComplaintReplies({userId}:{userId:string}){
 const [items,setItems]=useState<Reply[]>([])
 useEffect(()=>{if(!supabase)return;let active=true;void supabase.from('employee_complaint_replies').select('id,message,created_at').eq('employee_id',userId).order('created_at',{ascending:false}).then(({data})=>{if(active)setItems((data||[]) as Reply[])});return()=>{active=false}},[userId])
 if(!items.length)return null
 return <section className="complaint-editor" style={{marginTop:18}}><h3><MessageCircle size={18}/> پاسخ‌های رئیس بیمارستان</h3>{items.map(item=><article key={item.id} style={{padding:12,marginTop:10,borderRadius:12,background:'#f1f7f5'}}><p style={{whiteSpace:'pre-wrap'}}>{item.message}</p><small>{new Date(item.created_at).toLocaleString('fa-IR')}</small></article>)}</section>
}
