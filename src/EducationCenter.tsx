import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { BookOpen, CalendarClock, CheckCircle2, FileText, Plus, RefreshCw, Users, Video } from 'lucide-react'
import { supabase } from './lib/supabase'
import LiveClassRoom from './LiveClassRoom'

type Audience = 'physicians' | 'non_physicians' | 'all'
type Course = { id:string; title:string; description:string; audience:Audience; category:string; status:'draft'|'published'|'archived'; created_at:string }
type SessionItem = { id:string; course_id:string; title:string; starts_at:string; meeting_url:string; status:string; recording_enabled:boolean; recording_url:string; capacity:number|null }
type Material = { id:string; course_id:string; title:string; material_type:'video'|'document'|'link'; resource_url:string; is_published:boolean }
type StaffAudience = 'unassigned'|'physicians'|'non_physicians'
type StaffItem = { id:string; display_name:string; department:string|null; job_title:string|null; education_audience:StaffAudience }
type Props = { userId:string; audience:'پزشکان'|'غیرپزشکان'|null; canManage:boolean; canAssignAudience:boolean }
const audienceLabel = (v:Audience) => v==='physicians'?'پزشکان':v==='non_physicians'?'غیرپزشکان':'همه کارکنان'
const staffAudienceLabel = (v:StaffAudience) => v==='physicians'?'پزشکان':v==='non_physicians'?'غیرپزشکان':'تعیین‌نشده'

export default function EducationCenter({userId,audience,canManage,canAssignAudience}:Props) {
 const [courses,setCourses]=useState<Course[]>([])
 const [sessions,setSessions]=useState<SessionItem[]>([])
 const [materials,setMaterials]=useState<Material[]>([])
 const [staff,setStaff]=useState<StaffItem[]>([])
 const [enrolledSessions,setEnrolledSessions]=useState<string[]>([])
 const [cancelledSessions,setCancelledSessions]=useState<string[]>([])
 const [enrollmentCounts,setEnrollmentCounts]=useState<Record<string,number>>({})
 const [participantNames,setParticipantNames]=useState<Record<string,string[]>>({})
 const [joiningSession,setJoiningSession]=useState<SessionItem|null>(null)
 const [assignedAudience,setAssignedAudience]=useState<StaffAudience>('unassigned')
 const [selected,setSelected]=useState<string|null>(null)
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [title,setTitle]=useState('')
 const [description,setDescription]=useState('')
 const [courseAudience,setCourseAudience]=useState<Audience>(audience==='پزشکان'?'physicians':audience==='غیرپزشکان'?'non_physicians':'all')
 const [category,setCategory]=useState('عمومی')
 const [sessionTitle,setSessionTitle]=useState('')
 const [startsAt,setStartsAt]=useState('')
 const [meetingUrl,setMeetingUrl]=useState('')
 const [sessionCapacity,setSessionCapacity]=useState('')
 const [materialTitle,setMaterialTitle]=useState('')
 const [materialUrl,setMaterialUrl]=useState('')
 const [materialType,setMaterialType]=useState<'video'|'document'|'link'>('document')

 const load=useCallback(async()=>{
  if(!supabase){setError('اتصال پایگاه داده تنظیم نشده است.');setLoading(false);return}
  setLoading(true);setError('')
  const [cr,sr,mr,me,staffResult,enrollmentResult,summaryResult,managerEnrollments]=await Promise.all([
   supabase.from('education_courses').select('*').order('created_at',{ascending:false}),
   supabase.from('education_sessions').select('*').order('starts_at',{ascending:true}),
   supabase.from('education_materials').select('*').order('created_at',{ascending:false}),
   supabase.from('employee_profiles').select('education_audience').eq('id',userId).maybeSingle(),
   canAssignAudience
    ? supabase.from('employee_profiles').select('id,display_name,department,job_title,education_audience').eq('role','employee').eq('is_active',true).order('display_name')
    : Promise.resolve({data:[],error:null}),
   supabase.from('education_enrollments').select('session_id,status').eq('user_id',userId),
   supabase.rpc('education_session_enrollment_summary'),
   canManage ? supabase.from('education_enrollments').select('session_id,user_id').eq('status','enrolled') : Promise.resolve({data:[],error:null})
  ])
  const failure=cr.error||sr.error||mr.error||me.error||staffResult.error||enrollmentResult.error||summaryResult.error||managerEnrollments.error
  if(failure){setError('ساختار آموزش یا اطلاعات گروه کارکنان هنوز روی پایگاه داده فعال نشده است: '+failure.message);setLoading(false);return}
  const list=(cr.data||[]) as Course[]
  setCourses(list);setSessions((sr.data||[]) as SessionItem[]);setMaterials((mr.data||[]) as Material[])
  setAssignedAudience(((me.data as {education_audience?:StaffAudience}|null)?.education_audience||'unassigned') as StaffAudience)
  setStaff((staffResult.data||[]) as StaffItem[])
  setEnrolledSessions((enrollmentResult.data||[]).filter(item=>item.status==='enrolled').map(item=>item.session_id))
  setCancelledSessions((enrollmentResult.data||[]).filter(item=>item.status==='cancelled').map(item=>item.session_id))
  const counts:Record<string,number>={}
  for(const item of summaryResult.data||[])counts[item.session_id]=Number(item.enrolled_count)
  setEnrollmentCounts(counts)
  const grouped:Record<string,string[]>={}
  for(const item of managerEnrollments.data||[])(grouped[item.session_id]||= []).push(item.user_id)
  if(canManage&&Object.keys(grouped).length){
   const profiles=await supabase.from('employee_profiles').select('id,display_name').in('id',[...new Set(Object.values(grouped).flat())])
   if(!profiles.error){const names=Object.fromEntries((profiles.data||[]).map(p=>[p.id,p.display_name]));setParticipantNames(Object.fromEntries(Object.entries(grouped).map(([id,users])=>[id,users.map(uid=>names[uid]||'کاربر سامانه')])))}
  }else{setParticipantNames({})}
  if(selected&&!list.some(c=>c.id===selected))setSelected(null)
  setLoading(false)
 },[selected,userId,canAssignAudience,canManage])
 useEffect(()=>{void load()},[load])

 const createCourse=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!canManage)return
  setBusy(true);setError('');setNotice('')
  const {data,error}=await supabase.from('education_courses').insert({title:title.trim(),description:description.trim(),audience:courseAudience,category:category.trim()||'عمومی',status:'published',created_by:userId}).select('*').single()
  if(error)setError('ثبت دوره انجام نشد: '+error.message)
  else{setCourses(old=>[data as Course,...old]);setSelected(data.id);setTitle('');setDescription('');setNotice('دوره آموزشی منتشر شد.')}
  setBusy(false)
 }
 const createSession=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!canManage||!selected)return
  const start=new Date(startsAt)
  if(!startsAt||Number.isNaN(start.getTime())){setError('تاریخ و ساعت شروع را درست وارد کنید.');return}
  const parsedCapacity=sessionCapacity.trim()===''?null:Number(sessionCapacity)
  if(parsedCapacity!==null&&(!Number.isInteger(parsedCapacity)||parsedCapacity<1||parsedCapacity>10000)){setError('ظرفیت باید عدد صحیح بین ۱ تا ۱۰۰۰۰ باشد.');return}
  setBusy(true);setError('');setNotice('')
  const {data,error}=await supabase.from('education_sessions').insert({course_id:selected,title:sessionTitle.trim(),starts_at:start.toISOString(),meeting_url:meetingUrl.trim(),recording_enabled:true,capacity:parsedCapacity,created_by:userId}).select('*').single()
  if(error)setError('ثبت جلسه انجام نشد: '+error.message)
  else{setSessions(old=>[...old,data as SessionItem].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)));setSessionTitle('');setStartsAt('');setMeetingUrl('');setSessionCapacity('');setNotice('جلسه آموزشی زمان‌بندی شد.')}
  setBusy(false)
 }
 const createMaterial=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!canManage||!selected)return
  try{const parsed=new URL(materialUrl.trim());if(!['http:','https:'].includes(parsed.protocol))throw new Error('لینک باید با https یا http شروع شود.')}catch{setError('پیوند معتبر https وارد کنید.');return}
  setBusy(true);setError('');setNotice('')
  const {data,error}=await supabase.from('education_materials').insert({course_id:selected,title:materialTitle.trim(),material_type:materialType,resource_url:materialUrl.trim(),is_published:true,created_by:userId}).select('*').single()
  if(error)setError('ثبت منبع انجام نشد: '+error.message)
  else{setMaterials(old=>[data as Material,...old]);setMaterialTitle('');setMaterialUrl('');setNotice('منبع آموزشی منتشر شد.')}
  setBusy(false)
 }
 const saveStaffAudience=async(staffId:string,next:StaffAudience)=>{
  if(!supabase||!canAssignAudience)return
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('employee_profiles').update({education_audience:next}).eq('id',staffId)
  if(error)setError('ذخیره گروه آموزشی کارمند انجام نشد: '+error.message)
  else{setStaff(old=>old.map(item=>item.id===staffId?{...item,education_audience:next}:item));setNotice('گروه آموزشی کارمند به‌روزرسانی شد.')}
  setBusy(false)
 }

 const refreshEnrollmentCount=async(sessionId:string)=>{
  if(!supabase)return
  const {data,error}=await supabase.rpc('education_session_enrollment_summary')
  if(error){setError('عملیات انجام شد، اما به‌روزرسانی شمارنده ممکن نشد: '+error.message);return}
  const row=(data||[]).find((item:{session_id:string;enrolled_count:number})=>item.session_id===sessionId)
  setEnrollmentCounts(old=>({...old,[sessionId]:Number(row?.enrolled_count||0)}))
 }
 const enroll=async(sessionId:string)=>{
  if(!supabase||!userId)return
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('education_enrollments').upsert({session_id:sessionId,user_id:userId,status:'enrolled'},{onConflict:'session_id,user_id'})
  if(error)setError('ثبت‌نام انجام نشد: '+error.message)
  else {setEnrolledSessions(old=>old.includes(sessionId)?old:[...old,sessionId]);setCancelledSessions(old=>old.filter(id=>id!==sessionId));await refreshEnrollmentCount(sessionId);setNotice('ثبت‌نام شما برای این جلسه ثبت شد.')}
  setBusy(false)
 }
 const cancelEnrollment=async(sessionId:string)=>{
  if(!supabase||!userId)return
  setBusy(true);setError('');setNotice('')
  const {error}=await supabase.from('education_enrollments').update({status:'cancelled'}).eq('session_id',sessionId).eq('user_id',userId).eq('status','enrolled')
  if(error)setError('لغو ثبت‌نام انجام نشد: '+error.message)
  else{setEnrolledSessions(old=>old.filter(id=>id!==sessionId));setCancelledSessions(old=>old.includes(sessionId)?old:[...old,sessionId]);await refreshEnrollmentCount(sessionId);setNotice('ثبت‌نام شما لغو شد و ظرفیت جلسه آزاد شد.')}
  setBusy(false)
 }
 const effectiveAudience = assignedAudience==='physicians'?'پزشکان':assignedAudience==='non_physicians'?'غیرپزشکان':audience
 const visible=courses.filter(c=>canManage||c.status==='published').filter(c=>canManage||c.audience==='all'||(effectiveAudience==='پزشکان'?c.audience==='physicians':effectiveAudience==='غیرپزشکان'?c.audience==='non_physicians':false))
 const active=courses.find(c=>c.id===selected)||null
 const courseSessions=sessions.filter(s=>s.course_id===selected)
 const courseMaterials=materials.filter(m=>m.course_id===selected&&(canManage||m.is_published))

 return <section className="panel education-shell" dir="rtl">
  <div className="panel-title education-panel-title"><div><h2>{audience?'آموزش '+audience:'مرکز آموزش شهروند مدنی'}</h2><p>{canManage?'مدیریت دوره‌ها، جلسات و منابع آموزشی':'دوره‌ها و برنامه‌های آموزشی منتشرشده'}</p></div><BookOpen size={30}/></div>
  <div className="education-hero">
   <div className="education-hero-copy">
    <span className="education-eyebrow"><BookOpen size={14}/> آکادمی یادگیری شهروند مدنی</span>
    <h3>یادگیری، رشد و توانمندسازی</h3>
    <p>{canManage?'دوره‌های تخصصی را طراحی کنید، کلاس‌ها را برنامه‌ریزی کنید و مسیر یادگیری همکاران را مدیریت کنید.':'دانش و مهارت‌های تازه را در کلاس‌های آموزشی دنبال کنید و منابع موردنیازتان را همیشه در دسترس داشته باشید.'}</p>
    <div className="education-hero-tags"><span><Video size={13}/> کلاس آنلاین</span><span><FileText size={13}/> محتوای آموزشی</span><span><Users size={13}/> ویژه همکاران</span></div>
   </div>
   <div className="education-hero-art"><div className="education-orbit education-orbit-one"/><div className="education-orbit education-orbit-two"/><div className="education-book-art"><BookOpen size={47}/></div><span className="education-float education-float-one"><Video size={17}/></span><span className="education-float education-float-two"><FileText size={17}/></span></div>
  </div>
  <div className="education-metrics">
   <div><span className="education-metric-icon"><BookOpen size={18}/></span><strong>{visible.length.toLocaleString('fa-IR')}</strong><small>دوره قابل مشاهده</small></div>
   <div><span className="education-metric-icon"><CalendarClock size={18}/></span><strong>{sessions.filter(s=>visible.some(c=>c.id===s.course_id)).length.toLocaleString('fa-IR')}</strong><small>جلسه برنامه‌ریزی‌شده</small></div>
   <div><span className="education-metric-icon"><CheckCircle2 size={18}/></span><strong>{enrolledSessions.length.toLocaleString('fa-IR')}</strong><small>ثبت‌نام فعال شما</small></div>
  </div>
  {canAssignAudience&&<section className="admin-vendor-pending" style={{marginTop:18}}>
   <div className="admin-vendor-heading"><BookOpen/><div><h3>تعیین گروه آموزشی کارکنان</h3><p>گروه هر کارمند را مشخص کنید؛ تا زمان تعیین گروه، فقط دوره‌های عمومی برای او قابل مشاهده است.</p></div></div>
   {staff.length===0?<p className="demo-note">کارمند فعال برای تعیین گروه پیدا نشد.</p>:staff.map(item=><div className="admin-vendor-row" key={item.id}>
    <div className="staff-details"><strong>{item.display_name}</strong><small>{item.department||'بدون بخش'} · {item.job_title||'عنوان شغلی ثبت نشده'}</small><small>گروه فعلی: {staffAudienceLabel(item.education_audience)}</small></div>
    <select aria-label={'گروه آموزشی '+item.display_name} value={item.education_audience} disabled={busy} onChange={e=>void saveStaffAudience(item.id,e.target.value as StaffAudience)}>
     <option value="unassigned">تعیین‌نشده</option><option value="physicians">پزشکان</option><option value="non_physicians">کارکنان غیرپزشک</option>
    </select>
   </div>)}
  </section>}
  {canManage&&<form onSubmit={createCourse} className="admin-vendor-pending" style={{marginTop:18}}>
   <div className="admin-vendor-heading"><BookOpen/><div><h3>ایجاد دوره آموزشی</h3><p>دوره را برای پزشکان، کارکنان غیرپزشک یا هر دو گروه منتشر کنید.</p></div></div>
   <div className="admin-vendor-fields">
    <div><label>عنوان دوره</label><input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="عنوان دوره آموزشی"/></div>
    <div><label>گروه مخاطب</label><select value={courseAudience} onChange={e=>setCourseAudience(e.target.value as Audience)}><option value="physicians">پزشکان</option><option value="non_physicians">کارکنان غیرپزشک</option><option value="all">همه کارکنان</option></select></div>
    <div><label>دسته‌بندی</label><input value={category} onChange={e=>setCategory(e.target.value)} placeholder="مثلاً مهارت‌های بالینی"/></div>
    <div className="classified-form-wide"><label>توضیحات</label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="توضیح کوتاه درباره محتوای دوره"/></div>
   </div>
   <button className="primary-btn" disabled={busy}><Plus size={17}/> انتشار دوره</button>
  </form>}
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginTop:22}}><div className="education-section-heading"><div><span>مسیرهای یادگیری</span><h3>دوره‌های آموزشی</h3></div><button type="button" className="refresh-btn" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div></div>
  {loading?<p className="demo-note">در حال دریافت دوره‌ها…</p>:visible.length===0?<div className="empty-state"><BookOpen/><strong>هنوز دوره‌ای منتشر نشده است.</strong></div>:<div className="quick-grid">{visible.map(c=><button type="button" className={`quick-card education-course-card${selected===c.id?' is-selected':''}`} key={c.id} onClick={()=>setSelected(c.id)}><div className="quick-icon"><BookOpen/></div><div><strong>{c.title}</strong><span>{audienceLabel(c.audience)} · {c.category}</span><small className="education-course-cta">مشاهده جزئیات دوره <span>←</span></small></div></button>)}</div>}
  {active&&<section className="admin-vendor-pending" style={{marginTop:20}}>
   <div className="admin-vendor-heading"><div><h3>{active.title}</h3><p>{audienceLabel(active.audience)} · {active.category}</p></div><button type="button" className="refresh-btn" onClick={()=>setSelected(null)}>بستن</button></div>
   {active.description&&<p>{active.description}</p>}
   <h3 style={{marginTop:18}}>جلسات و کلاس‌ها</h3>
   {courseSessions.length===0?<p className="demo-note">هنوز جلسه‌ای برای این دوره برنامه‌ریزی نشده است.</p>:courseSessions.map(s=><article className="announcement-row education-session-card" key={s.id}><div className="notice-icon"><Video size={20}/></div><div style={{flex:1}}><strong>{s.title}</strong><p>{new Date(s.starts_at).toLocaleString('fa-IR')} · {s.capacity===null?'ظرفیت نامحدود':`ظرفیت: ${s.capacity.toLocaleString('fa-IR')} نفر`}` · ثبت‌نام‌شده: ${(enrollmentCounts[s.id]||0).toLocaleString('fa-IR')} · باقی‌مانده: ${s.capacity===null?'نامحدود':Math.max(0,s.capacity-(enrollmentCounts[s.id]||0)).toLocaleString('fa-IR')}`</p>{canManage&&<p className="demo-note">شرکت‌کنندگان: {(participantNames[s.id]||[]).join('، ')||'هنوز ثبت‌نامی وجود ندارد'}</p>}{(canManage||enrolledSessions.includes(s.id))&&s.meeting_url&&<a href={s.meeting_url} target="_blank" rel="noreferrer">پیوند جایگزین جلسه</a>}{s.recording_url&&<p><a href={s.recording_url} target="_blank" rel="noreferrer">مشاهده فایل ضبط‌شده</a></p>}</div>{canManage||enrolledSessions.includes(s.id)?<><button type="button" className="small-outline" disabled={busy} onClick={()=>setJoiningSession(s)}>ورود به کلاس</button>{!canManage&&<button type="button" className="small-outline" disabled={busy} onClick={()=>void cancelEnrollment(s.id)}>لغو ثبت‌نام</button>}</>:<button type="button" className="small-outline" disabled={busy} onClick={()=>void enroll(s.id)}>{cancelledSessions.includes(s.id)?'ثبت‌نام مجدد':'ثبت‌نام'}</button>}</article>)}
   {canManage&&<form onSubmit={createSession} className="admin-vendor-pending" style={{marginTop:16}}>
    <div className="admin-vendor-heading"><CalendarClock/><div><h4>زمان‌بندی جلسه جدید</h4><p>پیوند اتاق ویدئوکنفرانس را پس از آماده‌سازی سرویس وارد کنید.</p></div></div>
    <div className="admin-vendor-fields">
     <div><label>عنوان جلسه</label><input required minLength={3} value={sessionTitle} onChange={e=>setSessionTitle(e.target.value)} placeholder="عنوان کلاس"/></div>
     <div><label>تاریخ و ساعت شروع</label><input required type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></div>
     <div><label>پیوند کلاس آنلاین</label><input type="url" dir="ltr" value={meetingUrl} onChange={e=>setMeetingUrl(e.target.value)} placeholder="https://..."/></div>
     <div><label>ظرفیت ثبت‌نام (اختیاری)</label><input type="number" min="1" max="10000" step="1" value={sessionCapacity} onChange={e=>setSessionCapacity(e.target.value)} placeholder="خالی = نامحدود"/></div>
    </div>
    <p className="vendor-note">گزینه ضبط خودکار برای جلسه ثبت می‌شود؛ فعال شدن ضبط واقعی به اتصال و پیکربندی سرویس ویدئوکنفرانس نیاز دارد.</p>
    <button className="primary-btn" disabled={busy||!sessionTitle.trim()}><Plus size={17}/> ثبت جلسه</button>
   </form>}
   {canManage&&<form onSubmit={createMaterial} className="admin-vendor-pending" style={{marginTop:16}}>
    <div className="admin-vendor-heading"><FileText/><div><h4>افزودن منبع آموزشی</h4><p>لینک ویدئو، جزوه یا فایل آموزشی را ثبت کنید.</p></div></div>
    <div className="admin-vendor-fields">
     <div><label>عنوان منبع</label><input required minLength={2} value={materialTitle} onChange={e=>setMaterialTitle(e.target.value)} placeholder="عنوان فایل یا ویدئو"/></div>
     <div><label>نوع منبع</label><select value={materialType} onChange={e=>setMaterialType(e.target.value as 'video'|'document'|'link')}><option value="document">جزوه یا سند</option><option value="video">ویدئو</option><option value="link">پیوند آموزشی</option></select></div>
     <div className="classified-form-wide"><label>آدرس منبع</label><input required type="url" dir="ltr" value={materialUrl} onChange={e=>setMaterialUrl(e.target.value)} placeholder="https://..."/></div>
    </div>
    <button className="primary-btn" disabled={busy||!materialTitle.trim()||!materialUrl.trim()}><Plus size={17}/> انتشار منبع</button>
   </form>}
   <h3 style={{marginTop:18}}>منابع و فایل‌های آموزشی</h3>
   {courseMaterials.length===0?<p className="demo-note">هنوز منبع آموزشی منتشر نشده است.</p>:courseMaterials.map(m=><article className="announcement-row education-material-card" key={m.id}><div className="notice-icon"><FileText size={20}/></div><div><strong>{m.title}</strong><p><a href={m.resource_url} target="_blank" rel="noreferrer">بازکردن منبع آموزشی</a></p></div></article>)}
  </section>}
  {joiningSession&&<LiveClassRoom sessionId={joiningSession.id} sessionTitle={joiningSession.title} canManage={canManage} recordingEnabled={joiningSession.recording_enabled} onClose={()=>setJoiningSession(null)}/>}
  {(error||notice)&&<div className={error?'message error-message':'message success-message'}>{error||notice}</div>}
  <p className="demo-note">ضبط جلسه فقط با شروع مدیر آموزش فعال می‌شود؛ فایل‌های نهایی در آرشیو خصوصی قرار می‌گیرند و دسترسی بر اساس گروه آموزشی کنترل می‌شود.</p>
 </section>
}
