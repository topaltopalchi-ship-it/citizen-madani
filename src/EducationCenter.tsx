import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { BookOpen, CalendarClock, CheckCircle2, ClipboardList, FileText, Plus, RefreshCw, Trash2, Users, Video } from 'lucide-react'
import { supabase } from './lib/supabase'
import LiveClassRoom from './LiveClassRoom'
import EducationExams from './EducationExams'
import { createQrMatrix } from './lib/qrCode'
import './education-theme.css'
import { formatPersianDate, formatPersianDateTime, formatPersianDateTimeInput, parsePersianDateTime } from './lib/persianDate'

type Audience = 'physicians' | 'non_physicians' | 'all'
type Course = { id:string; title:string; description:string; audience:Audience; category:string; status:'draft'|'published'|'archived'; created_at:string }
type SessionItem = { id:string; course_id:string; title:string; starts_at:string; ends_at:string|null; meeting_url:string; status:string; recording_enabled:boolean; capacity:number|null }
type Material = { id:string; course_id:string; title:string; material_type:'video'|'document'|'link'; resource_url:string; is_published:boolean }
type StaffAudience = 'unassigned'|'physicians'|'non_physicians'
type StaffItem = { id:string; display_name:string; role:string; department:string|null; job_title:string|null; education_audience:StaffAudience }
type Props = { userId:string; audience:'پزشکان'|'غیرپزشکان'|null; canManage:boolean; canAssignAudience:boolean }
type AttendanceReportRow = { phone_number:string|null; session_id:string; course_id:string; user_id:string; joined_at:string; left_at:string|null; duration_seconds:number; session_title:string; course_title:string; participant_name:string; department:string|null }
type CertificateView = { id:string; verification_token:string; user_id:string; session_id:string; issued_at:string; revoked_at:string|null; participant_name:string; session_title:string; course_title:string }
type RecordingView = { id:string; session_id:string; storage_path:string; status:string; archived_at:string|null; started_at:string; ended_at:string|null; error_message:string; session_title:string; course_title:string }
const audienceLabel = (v:Audience) => v==='physicians'?'پزشکان':v==='non_physicians'?'غیرپزشکان':'همه کارکنان'
const staffAudienceLabel = (v:StaffAudience) => v==='physicians'?'پزشکان':v==='non_physicians'?'غیرپزشکان':'تعیین‌نشده'
const staffRoleLabel = (v:string) => ({employee:'کارمند',vendor:'غرفه‌دار',welfare_manager:'مسئول امور رفاهی',admin:'مدیر سامانه',education_manager:'مسئول آموزش',hospital_management:'مدیریت بیمارستان',hospital_president:'ریاست بیمارستان'} as Record<string,string>)[v] || v


function CertificateQr({value}:{value:string}) {
 let matrix:boolean[][]
 try {
  matrix=createQrMatrix(value)
 } catch {
  return <p role="status" className="demo-note">نشانی اعتبارسنجی برای QR بیش از ظرفیت این کدساز است. کد UUID بالا را برای اعتبارسنجی دستی استفاده کنید.</p>
 }
 const quietZone=4
 const size=matrix.length+quietZone*2
 return <svg role="img" aria-label="کد QR اعتبارسنجی گواهی" viewBox={`0 0 ${size} ${size}`} width="180" height="180" shapeRendering="crispEdges" style={{display:'block',background:'#fff',padding:8,borderRadius:8,maxWidth:'100%' }}>
  <rect width={size} height={size} fill="#fff"/>
  {matrix.map((row,y)=>row.map((dark,x)=>dark?<rect key={`${x}-${y}`} x={x+quietZone} y={y+quietZone} width="1" height="1" fill="#111"/>:null))}
 </svg>
}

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
 const [endsAt,setEndsAt]=useState('')
 const [meetingUrl,setMeetingUrl]=useState('')
 const [sessionCapacity,setSessionCapacity]=useState('')
 const [materialTitle,setMaterialTitle]=useState('')
 const [materialUrl,setMaterialUrl]=useState('')
 const [materialType,setMaterialType]=useState<'video'|'document'|'link'>('document')
 const [adminTab,setAdminTab]=useState<'reports'|'certificates'|null>(null)
 const [reportRows,setReportRows]=useState<AttendanceReportRow[]>([])
 const [reportCourseFilter,setReportCourseFilter]=useState('all')
 const [reportSessionFilter,setReportSessionFilter]=useState('all')
 const [certificateRows,setCertificateRows]=useState<CertificateView[]>([])
 const [certificateToken,setCertificateToken]=useState(()=>new URLSearchParams(window.location.search).get('certificate')||'')
 const [certificateVerification,setCertificateVerification]=useState<{is_valid:boolean;participant_name:string;course_title:string;session_title:string;issued_at:string}|null>(null)
 const [adminLoading,setAdminLoading]=useState(false)

 const load=useCallback(async()=>{
  if(!supabase){setError('اتصال پایگاه داده تنظیم نشده است.');setLoading(false);return}
  setLoading(true);setError('')
  const [cr,sr,mr,me,staffResult,enrollmentResult,summaryResult,managerEnrollments]=await Promise.all([
   supabase.from('education_courses').select('*').order('created_at',{ascending:false}),
   supabase.from('education_sessions').select('*').order('starts_at',{ascending:true}),
   supabase.from('education_materials').select('*').order('created_at',{ascending:false}),
   supabase.from('employee_profiles').select('education_audience').eq('id',userId).maybeSingle(),
   canAssignAudience
    ? supabase.from('employee_profiles').select('id,display_name,role,department,job_title,education_audience').eq('is_active',true).order('display_name')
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
  e.preventDefault()
  if(!supabase||!canManage)return
  setError('');setNotice('')
  const selectedCourse=courses.find(course=>course.id===selected&&course.status!=='archived')
  if(!selected||!selectedCourse){setError('ابتدا یک دوره آموزشی معتبر را از فهرست دوره‌ها انتخاب کنید؛ جلسه بدون دوره ثبت نمی‌شود.');return}
  if(!sessionTitle.trim()||sessionTitle.trim().length<3){setError('عنوان جلسه باید حداقل ۳ نویسه باشد.');return}
  const start=parsePersianDateTime(startsAt)
  if(!start){setError('تاریخ شروع را شمسی و به شکل ۱۴۰۵/۰۹/۲۳ ۱۴:۳۰ وارد کنید.');return}
  const end=parsePersianDateTime(endsAt)
  if(!end||end<=start){setError('زمان پایان باید بعد از زمان شروع باشد؛ برای صدور گواهی ضروری است.');return}
  const parsedCapacity=sessionCapacity.trim()===''?null:Number(sessionCapacity)
  if(parsedCapacity!==null&&(!Number.isInteger(parsedCapacity)||parsedCapacity<1||parsedCapacity>10000)){setError('ظرفیت باید عدد صحیح بین ۱ تا ۱۰۰۰۰ باشد.');return}
  setBusy(true)
  try{
   const {data,error}=await supabase.from('education_sessions').insert({course_id:selectedCourse.id,title:sessionTitle.trim(),starts_at:start.toISOString(),ends_at:end.toISOString(),meeting_url:meetingUrl.trim(),recording_enabled:false,capacity:parsedCapacity,created_by:userId}).select('*').single()
   if(error){setError('ثبت جلسه انجام نشد: '+error.message);return}
   if(!data){setError('جلسه ثبت نشد؛ پایگاه داده پاسخی برنگرداند.');return}
   setSessions(old=>[...old,data as SessionItem].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)))
   setSessionTitle('');setStartsAt('');setEndsAt('');setMeetingUrl('');setSessionCapacity('')
   setNotice('جلسه آموزشی برای دوره «'+selectedCourse.title+'» با موفقیت زمان‌بندی شد.')
  }catch(err){setError('خطای غیرمنتظره هنگام ثبت جلسه: '+(err instanceof Error?err.message:String(err)))}
  finally{setBusy(false)}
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

 const updateCourse=async(course:Course)=>{
  if(!supabase||!canManage)return
  const nextTitle=window.prompt('عنوان دوره',course.title);if(nextTitle===null)return
  if(nextTitle.trim().length<3){setError('عنوان دوره باید حداقل ۳ نویسه باشد.');return}
  const nextDescription=window.prompt('توضیحات دوره',course.description||'');if(nextDescription===null)return
  const nextAudience=window.prompt('مخاطب: physicians / non_physicians / all',course.audience);if(nextAudience===null)return
  if(!['physicians','non_physicians','all'].includes(nextAudience)){setError('گروه مخاطب نامعتبر است.');return}
  setBusy(true);setError('')
  const {data,error}=await supabase.from('education_courses').update({title:nextTitle.trim(),description:nextDescription.trim(),audience:nextAudience}).eq('id',course.id).select('*').single()
  if(error)setError('ویرایش دوره انجام نشد: '+error.message)
  else{setCourses(old=>old.map(item=>item.id===course.id?data as Course:item));setNotice('مشخصات دوره به‌روزرسانی شد.')}
  setBusy(false)
 }
 const archiveCourse=async(course:Course)=>{
  if(!supabase||!canManage||!window.confirm('دوره آرشیو شود؟ سوابق ثبت‌نام و حضور حذف نخواهند شد.'))return
  setBusy(true);const {error}=await supabase.from('education_courses').update({status:'archived'}).eq('id',course.id)
  if(error)setError('آرشیو دوره انجام نشد: '+error.message)
  else{setCourses(old=>old.map(item=>item.id===course.id?{...item,status:'archived'}:item));setNotice('دوره بدون حذف سوابق آرشیو شد.')}
  setBusy(false)
 }
 const deleteCourse=async(course:Course)=>{
  if(!supabase||!canManage||busy)return
  setBusy(true);setError('');setNotice('')
  try{
   const [sessionCheck,materialCheck]=await Promise.all([
    supabase.from('education_sessions').select('id',{count:'exact',head:true}).eq('course_id',course.id),
    supabase.from('education_materials').select('id',{count:'exact',head:true}).eq('course_id',course.id)
   ])
   if(sessionCheck.error||materialCheck.error){setError('امکان بررسی وابستگی‌های دوره فراهم نشد؛ هیچ چیزی حذف نشد.');return}
   const sessionCount=sessionCheck.count||0, materialCount=materialCheck.count||0
   if(sessionCount||materialCount){setError('این دوره '+sessionCount.toLocaleString('fa-IR')+' جلسه و '+materialCount.toLocaleString('fa-IR')+' منبع آموزشی دارد. برای حفظ سوابق حضور و محتوا، حذف مستقیم ممکن نیست؛ در صورت نیاز از «آرشیو امن» استفاده کنید.');return}
   if(!window.confirm('دوره «'+course.title+'» برای همیشه حذف شود؟ این عمل فقط برای دوره بدون جلسه و منبع آموزشی مجاز است.'))return
   const {error}=await supabase.from('education_courses').delete().eq('id',course.id)
   if(error){setError('حذف دوره انجام نشد: '+error.message);return}
   setCourses(old=>old.filter(item=>item.id!==course.id));if(selected===course.id)setSelected(null)
   setNotice('دوره «'+course.title+'» حذف شد.')
  }catch(err){setError('خطای غیرمنتظره در حذف دوره: '+(err instanceof Error?err.message:String(err)))}
  finally{setBusy(false)}
 }
 const editSession=async(session:SessionItem)=>{
  if(!supabase||!canManage)return
  const nextTitle=window.prompt('عنوان جلسه',session.title);if(nextTitle===null)return
  const nextStart=window.prompt('زمان شروع (شمسی: ۱۴۰۵/۰۹/۲۳ ۱۴:۳۰)',formatPersianDateTimeInput(session.starts_at));if(nextStart===null)return
  const nextEnd=window.prompt('زمان پایان (شمسی: ۱۴۰۵/۰۹/۲۳ ۱۵:۳۰)',session.ends_at?formatPersianDateTimeInput(session.ends_at):'');if(nextEnd===null)return
  const parsed=parsePersianDateTime(nextStart), parsedEnd=parsePersianDateTime(nextEnd);if(!parsed||!parsedEnd||parsedEnd<=parsed){setError('زمان شروع و پایان را به‌صورت شمسی و معتبر وارد کنید.');return}
  setBusy(true);const {data,error}=await supabase.from('education_sessions').update({title:nextTitle.trim(),starts_at:parsed.toISOString(),ends_at:parsedEnd.toISOString()}).eq('id',session.id).select('*').single()
  if(error)setError('ویرایش جلسه انجام نشد: '+error.message)
  else{setSessions(old=>old.map(item=>item.id===session.id?data as SessionItem:item));setNotice('جلسه به‌روزرسانی شد.')}
  setBusy(false)
 }
 const cancelSession=async(session:SessionItem)=>{
  if(!supabase||!canManage||!window.confirm('جلسه لغو شود؟ سوابق آن حفظ می‌شود.'))return
  setBusy(true);const {error}=await supabase.from('education_sessions').update({status:'cancelled'}).eq('id',session.id)
  if(error)setError('لغو جلسه انجام نشد: '+error.message)
  else{setSessions(old=>old.map(item=>item.id===session.id?{...item,status:'cancelled'}:item));setNotice('جلسه لغو شد؛ سوابق حفظ شده‌اند.')}
  setBusy(false)
 }
 const editMaterial=async(material:Material)=>{
  if(!supabase||!canManage)return
  const nextTitle=window.prompt('عنوان منبع',material.title);if(nextTitle===null)return
  const nextUrl=window.prompt('آدرس منبع',material.resource_url);if(nextUrl===null)return
  try{const u=new URL(nextUrl.trim());if(!['https:','http:'].includes(u.protocol))throw new Error()}catch{setError('آدرس منبع معتبر نیست.');return}
  setBusy(true);const {data,error}=await supabase.from('education_materials').update({title:nextTitle.trim(),resource_url:nextUrl.trim()}).eq('id',(material as Material & {id:string}).id).select('*').single()
  if(error)setError('ویرایش منبع انجام نشد: '+error.message)
  else{setMaterials(old=>old.map(item=>(item as Material & {id:string}).id===data.id?data as Material:item));setNotice('منبع آموزشی ویرایش شد.')}
  setBusy(false)
 }
 const toggleMaterialPublication=async(material:Material & {id:string})=>{
  if(!supabase||!canManage)return
  setBusy(true);const {error}=await supabase.from('education_materials').update({is_published:!material.is_published}).eq('id',material.id)
  if(error)setError('تغییر وضعیت انتشار منبع انجام نشد: '+error.message)
  else{setMaterials(old=>old.map(item=>(item as Material & {id:string}).id===material.id?{...item,is_published:!material.is_published}:item));setNotice(material.is_published?'منبع از دسترس کارکنان خارج شد.':'منبع منتشر شد.')}
  setBusy(false)
 }
 const loadAttendanceReport=async()=>{
  if(!supabase||!canManage)return
  setAdminLoading(true);setError('')
  const [a,sr,cr,pr]=await Promise.all([
   supabase.from('education_attendance').select('session_id,user_id,phone_number,joined_at,left_at,duration_seconds').order('joined_at',{ascending:false}),
   supabase.from('education_sessions').select('id,course_id,title'),
   supabase.from('education_courses').select('id,title'),
   supabase.from('employee_profiles').select('id,display_name,department')
  ])
  const failure=a.error||sr.error||cr.error||pr.error
  if(failure)setError('دریافت گزارش حضور ممکن نشد: '+failure.message)
  else{
   const sessionsById=Object.fromEntries((sr.data||[]).map(x=>[x.id,x]))
   const coursesById=Object.fromEntries((cr.data||[]).map(x=>[x.id,x.title]))
   const peopleById=Object.fromEntries((pr.data||[]).map(x=>[x.id,x]))
   setReportRows((a.data||[]).map(row=>{const session=sessionsById[row.session_id];const person=peopleById[row.user_id];return {...row,course_id:session?.course_id||'',session_title:session?.title||'جلسه نامشخص',course_title:coursesById[session?.course_id]||'دوره نامشخص',participant_name:person?.display_name||'کاربر سامانه',department:person?.department||null}}))
  }
  setAdminLoading(false)
 }
 const filteredReportRows=reportRows.filter(row=>(reportCourseFilter==='all'||row.course_id===reportCourseFilter)&&(reportSessionFilter==='all'||row.session_id===reportSessionFilter))
 const exportAttendanceCsv=()=>{
  const header=['نام کارمند','بخش','شماره موبایل ثبت‌شده','دوره','جلسه','زمان ورود','زمان خروج','مدت حضور (ثانیه)']
  // Prefix formula-like user text so spreadsheet apps treat it as data, not a formula.
  const cell=(value:unknown)=>{
   const raw=String(value??'')
   const safe=/^[\u0000-\u0020]*[=+@-]/.test(raw)?"'"+raw:raw
   return '"'+safe.replace(/"/g,'""')+'"'
  }
  const lines=[header,...filteredReportRows.map(r=>[r.participant_name,r.department,r.phone_number||'',r.course_title,r.session_title,r.joined_at,r.left_at||'',r.duration_seconds])].map(row=>row.map(cell).join(','))
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8;'})
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='education-attendance-report.csv';a.click();URL.revokeObjectURL(url)
 }
 const loadCertificates=async()=>{
  if(!supabase||!canManage)return
  setAdminLoading(true);setError('')
  const [c,sr,cr,pr]=await Promise.all([
   supabase.from('education_certificates').select('*').order('issued_at',{ascending:false}),
   supabase.from('education_sessions').select('id,title,course_id'),
   supabase.from('education_courses').select('id,title'),
   supabase.from('employee_profiles').select('id,display_name')
  ])
  const failure=c.error||sr.error||cr.error||pr.error
  if(failure)setError('دریافت گواهی‌ها ممکن نشد: '+failure.message)
  else{
   const sessionsById=Object.fromEntries((sr.data||[]).map(x=>[x.id,x]))
   const coursesById=Object.fromEntries((cr.data||[]).map(x=>[x.id,x.title]))
   const peopleById=Object.fromEntries((pr.data||[]).map(x=>[x.id,x.display_name]))
   setCertificateRows((c.data||[]).map(row=>{const session=sessionsById[row.session_id];return {...row,participant_name:peopleById[row.user_id]||'کاربر سامانه',session_title:session?.title||'جلسه',course_title:coursesById[session?.course_id]||'دوره'}}))
  }
  setAdminLoading(false)
 }
 const issueCertificates=async(sessionId:string)=>{
  if(!supabase||!canManage)return
  const raw=window.prompt('حداقل درصد حضور برای صدور گواهی (پیشنهاد: ۸۰)', '80');if(raw===null)return
  const threshold=Number(raw);if(!Number.isInteger(threshold)||threshold<1||threshold>100){setError('درصد حضور باید عدد صحیح بین ۱ تا ۱۰۰ باشد.');return}
  setAdminLoading(true);const {data,error}=await supabase.rpc('education_issue_session_certificates',{p_session_id:sessionId,p_minimum_attendance_percent:threshold})
  if(error)setError('صدور گواهی انجام نشد: '+error.message)
  else{setNotice(Number(data||0).toLocaleString('fa-IR')+' گواهی صادر یا به‌روزرسانی شد.');await loadCertificates()}
  setAdminLoading(false)
 }
 const revokeCertificate=async(id:string)=>{
  if(!supabase||!canManage||!window.confirm('این گواهی باطل شود؟'))return
  setAdminLoading(true);const {error}=await supabase.from('education_certificates').update({revoked_at:new Date().toISOString()}).eq('id',id)
  if(error)setError('ابطال گواهی انجام نشد: '+error.message)
  else{setCertificateRows(old=>old.map(item=>item.id===id?{...item,revoked_at:new Date().toISOString()}:item));setNotice('گواهی باطل شد و اعتبارسنجی آن نامعتبر خواهد بود.')}
  setAdminLoading(false)
 }
 const verifyCertificate=async()=>{
  if(!supabase||!certificateToken.trim())return
  const {data,error}=await supabase.rpc('education_verify_certificate',{p_token:certificateToken.trim()})
  if(error){setError('اعتبارسنجی گواهی انجام نشد: '+error.message);return}
  setCertificateVerification((data||[])[0]||{is_valid:false,participant_name:'',course_title:'',session_title:'',issued_at:''})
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

 useEffect(()=>{if(certificateToken)void verifyCertificate()},[])

 return <section className="panel education-shell" dir="rtl">
  <div className="panel-title education-panel-title"><div><h2>{audience?'آموزش '+audience:'مرکز آموزش شهروند مدنی'}</h2><p>{canManage?'مدیریت دوره‌ها، جلسات و منابع آموزشی':'دوره‌ها و برنامه‌های آموزشی منتشرشده'}</p></div><BookOpen size={30}/></div>
  <section className="education-action-hub" aria-label="میانبرهای مرکز آموزش">
   <div className="education-action-heading"><div><span>دسترسی سریع</span><h3>چه کاری می‌خواهید انجام دهید؟</h3></div><small>همه بخش‌ها با یک لمس در دسترس‌اند</small></div>
   <div className="education-action-grid">
    <button type="button" className="education-action-card education-action-primary" onClick={()=>document.getElementById('education-course-list')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><BookOpen size={24}/></span><strong>دوره‌ها و کلاس‌ها</strong><small>مشاهده دوره‌ها و ورود به کلاس آنلاین</small></button>
    <button type="button" className="education-action-card" onClick={()=>document.getElementById('education-exams')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><ClipboardList size={24}/></span><strong>آزمون‌های چهارگزینه‌ای</strong><small>شرکت در آزمون و مشاهده نتیجه</small></button>
    <button type="button" className="education-action-card" onClick={()=>document.getElementById('education-course-list')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><FileText size={24}/></span><strong>محتوای آموزشی</strong><small>جزوه‌ها، فایل‌ها و منابع هر دوره</small></button>
    <button type="button" className="education-action-card" onClick={()=>document.getElementById('education-course-list')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><Video size={24}/></span><strong>کلاس‌های آنلاین</strong><small>جلسات زنده و پیوستن به کلاس</small></button>
    {canManage&&<><button type="button" className="education-action-card education-action-manager" onClick={()=>document.getElementById('education-create-course')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><Plus size={24}/></span><strong>ایجاد دوره جدید</strong><small>تعریف و انتشار دوره آموزشی</small></button>
    <button type="button" className="education-action-card education-action-manager" onClick={()=>document.getElementById('education-admin-tools')?.scrollIntoView({behavior:'smooth',block:'start'})}><span className="education-action-icon"><Users size={24}/></span><strong>مدیریت آموزش</strong><small>گزارش حضور، گواهی و کارکنان</small></button></>}
   </div>
  </section>
  <div className="education-metrics">
   <div><span className="education-metric-icon"><BookOpen size={18}/></span><strong>{visible.length.toLocaleString('fa-IR')}</strong><small>دوره قابل مشاهده</small></div>
   <div><span className="education-metric-icon"><CalendarClock size={18}/></span><strong>{sessions.filter(s=>visible.some(c=>c.id===s.course_id)).length.toLocaleString('fa-IR')}</strong><small>جلسه برنامه‌ریزی‌شده</small></div>
   <div><span className="education-metric-icon"><CheckCircle2 size={18}/></span><strong>{enrolledSessions.length.toLocaleString('fa-IR')}</strong><small>ثبت‌نام فعال شما</small></div>
  </div>
  {certificateToken&&<section className="admin-vendor-pending" style={{marginTop:18}}><h3>اعتبارسنجی گواهی آموزشی</h3><p>کد گواهی از پیوند یا QR دریافت شده است.</p><button type="button" className="primary-btn" onClick={()=>void verifyCertificate()}>بررسی اعتبار گواهی</button>{certificateVerification&&<p className="demo-note">{certificateVerification.is_valid?'گواهی معتبر است':'گواهی نامعتبر یا باطل شده است'} {certificateVerification.participant_name&&' · '+certificateVerification.participant_name+' · '+certificateVerification.course_title+' · '+certificateVerification.session_title}</p>}</section>}
  {canManage&&<section id="education-admin-tools" className="admin-vendor-pending" style={{marginTop:18}}>
   <div className="admin-vendor-heading"><BookOpen/><div><h3>ابزارهای مدیریت آموزش</h3><p>ویرایش دوره‌ها، گزارش حضور و گواهی‌ها</p></div></div>
   <div className="education-hero-tags">
    <button type="button" className="small-outline" onClick={()=>{setAdminTab('reports');void loadAttendanceReport()}}>گزارش حضور و خروجی Excel</button>
    <button type="button" className="small-outline" onClick={()=>{setAdminTab('certificates');void loadCertificates()}}>گواهی‌ها و اعتبارسنجی</button>
       </div>
   {adminLoading&&<p className="demo-note">در حال دریافت اطلاعات…</p>}
   {adminTab==='reports'&&<div style={{marginTop:14}}>
    <div className="admin-vendor-heading"><h4>گزارش حضور و غیاب</h4><button type="button" className="small-outline" onClick={exportAttendanceCsv} disabled={!reportRows.length}>دریافت فایل Excel-compatible (CSV)</button></div>
    {reportRows.length>0&&<div className="admin-vendor-fields"><div><label>فیلتر دوره</label><select value={reportCourseFilter} onChange={e=>{setReportCourseFilter(e.target.value);setReportSessionFilter('all')}}><option value="all">همه دوره‌ها</option>{[...new Map(reportRows.map(r=>[r.course_id,r.course_title])).entries()].map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></div><div><label>فیلتر جلسه</label><select value={reportSessionFilter} onChange={e=>setReportSessionFilter(e.target.value)}><option value="all">همه جلسات</option>{reportRows.filter(r=>reportCourseFilter==='all'||r.course_id===reportCourseFilter).filter((r,i,arr)=>arr.findIndex(x=>x.session_id===r.session_id)===i).map(r=><option key={r.session_id} value={r.session_id}>{r.session_title}</option>)}</select></div></div>}{filteredReportRows.length===0?<p className="demo-note">رکورد حضوری برای این فیلتر وجود ندارد.</p>:filteredReportRows.map((r,i)=><article className="announcement-row" key={r.session_id+r.user_id+i}><div style={{flex:1}}><strong>{r.participant_name} · {r.course_title}</strong><p>{r.session_title} · {r.department||'بخش ثبت نشده'} · موبایل: {r.phone_number||'ثبت نشده'}</p><small>{formatPersianDateTime(r.joined_at)} · {Math.floor(r.duration_seconds/60).toLocaleString('fa-IR')} دقیقه</small></div></article>)}
   </div>}
   {adminTab==='certificates'&&<div style={{marginTop:14}}>
    <div className="admin-vendor-heading"><h4>صدور گواهی پایان دوره</h4></div>
    <p className="demo-note">برای جلسه تکمیل‌شده، معیار حضور را تعیین کنید. پیش‌فرض ۸۰٪ است؛ فقط حضور ثبت‌شده در سرور ملاک خواهد بود.</p>
    {sessions.filter(x=>x.status==='completed').map(x=><div className="admin-vendor-row" key={x.id}><strong>{x.title}</strong><button type="button" className="small-outline" disabled={adminLoading} onClick={()=>void issueCertificates(x.id)}>صدور گواهی</button></div>)}
    <h4 style={{marginTop:14}}>گواهی‌های صادرشده</h4>
    {certificateRows.map(c=><article className="announcement-row" key={c.id}><div style={{flex:1}}><strong>{c.participant_name} · {c.course_title}</strong><p>{c.session_title} · {formatPersianDate(c.issued_at)}</p><small>{c.revoked_at?'باطل‌شده':'معتبر'} · کد: {c.verification_token}</small><div style={{marginTop:8}}><CertificateQr value={window.location.origin+'/?certificate='+c.verification_token}/><small>این QR در همین دستگاه تولید می‌شود و کد اعتبارسنجی به سرویس بیرونی ارسال نمی‌شود.</small></div></div>{!c.revoked_at&&<button type="button" className="small-outline" onClick={()=>void revokeCertificate(c.id)}>ابطال</button>}</article>)}
    <div className="admin-vendor-pending" style={{marginTop:12}}><h4>اعتبارسنجی گواهی</h4><div className="admin-vendor-fields"><div className="classified-form-wide"><label>کد اعتبارسنجی</label><input dir="ltr" value={certificateToken} onChange={e=>{setCertificateToken(e.target.value);setCertificateVerification(null)}} placeholder="UUID گواهی"/></div></div><button type="button" className="primary-btn" onClick={()=>void verifyCertificate()}>بررسی اعتبار گواهی</button>{certificateVerification&&<p className="demo-note">{certificateVerification.is_valid?'گواهی معتبر است':'گواهی نامعتبر یا باطل شده است'} {certificateVerification.participant_name&&' · '+certificateVerification.participant_name+' · '+certificateVerification.course_title+' · '+certificateVerification.session_title}</p>}</div>
   </div>}
      <div style={{marginTop:10}}><button type="button" className="refresh-btn" onClick={()=>setAdminTab(null)}>بستن ابزار مدیریت</button></div>
  </section>}
  {canAssignAudience&&<section id="education-staff-groups" className="admin-vendor-pending" style={{marginTop:18}}>
   <div className="admin-vendor-heading"><BookOpen/><div><h3>تعیین گروه آموزشی کارکنان و مسئولان</h3><p>کارمندان، غرفه‌داران، مسئولان امور رفاهی و سایر نقش‌های فعال سامانه در این فهرست نمایش داده می‌شوند.</p></div></div>
   {staff.length===0?<p className="demo-note">کاربر فعال برای تعیین گروه پیدا نشد.</p>:staff.map(item=><div className="admin-vendor-row" key={item.id}>
    <div className="staff-details"><strong>{item.display_name}</strong><small>{staffRoleLabel(item.role)} · {item.department||'بدون بخش'} · {item.job_title||'عنوان شغلی ثبت نشده'}</small><small>گروه فعلی: {staffAudienceLabel(item.education_audience)}</small></div>
    <select aria-label={'گروه آموزشی '+item.display_name} value={item.education_audience} disabled={busy} onChange={e=>void saveStaffAudience(item.id,e.target.value as StaffAudience)}>
     <option value="unassigned">تعیین‌نشده</option><option value="physicians">پزشکان</option><option value="non_physicians">کارکنان غیرپزشک</option>
    </select>
   </div>)}
  </section>}
  {canManage&&<form id="education-create-course" onSubmit={createCourse} className="admin-vendor-pending" style={{marginTop:18}}>
   <div className="admin-vendor-heading"><BookOpen/><div><h3>ایجاد دوره آموزشی</h3><p>دوره را برای پزشکان، کارکنان غیرپزشک یا هر دو گروه منتشر کنید.</p></div></div>
   <div className="admin-vendor-fields">
    <div><label>عنوان دوره</label><input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="عنوان دوره آموزشی"/></div>
    <div><label>گروه مخاطب</label><select value={courseAudience} onChange={e=>setCourseAudience(e.target.value as Audience)}><option value="physicians">پزشکان</option><option value="non_physicians">کارکنان غیرپزشک</option><option value="all">همه کارکنان</option></select></div>
    <div><label>دسته‌بندی</label><input value={category} onChange={e=>setCategory(e.target.value)} placeholder="مثلاً مهارت‌های بالینی"/></div>
    <div className="classified-form-wide"><label>توضیحات</label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="توضیح کوتاه درباره محتوای دوره"/></div>
   </div>
   <button className="primary-btn" disabled={busy}><Plus size={17}/> انتشار دوره</button>
  </form>}
  <div id="education-exams"><EducationExams userId={userId} canManage={canManage} courses={courses}/></div>
  <div id="education-course-list" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginTop:22,scrollMarginTop:100}}><div className="education-section-heading"><div><span>مسیرهای یادگیری</span><h3>دوره‌های آموزشی</h3></div><button type="button" className="refresh-btn" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div></div>
  {loading?<p className="demo-note">در حال دریافت دوره‌ها…</p>:visible.length===0?<div className="empty-state"><BookOpen/><strong>هنوز دوره‌ای منتشر نشده است.</strong></div>:<div className="quick-grid">{visible.map(c=><button type="button" className={`quick-card education-course-card${selected===c.id?' is-selected':''}`} key={c.id} onClick={()=>setSelected(c.id)}><div className="quick-icon"><BookOpen/></div><div><strong>{c.title}</strong><span>{audienceLabel(c.audience)} · {c.category}</span><small className="education-course-cta">مشاهده جزئیات دوره <span>←</span></small></div></button>)}</div>}
  {active&&<section className="admin-vendor-pending" style={{marginTop:20}}>
   <div className="admin-vendor-heading"><div><h3>{active.title}</h3><p>{audienceLabel(active.audience)} · {active.category} · وضعیت: {active.status}</p></div><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{canManage&&<><button type="button" className="small-outline" disabled={busy} onClick={()=>void updateCourse(active)}>ویرایش دوره</button>{active.status!=='archived'&&<button type="button" className="small-outline" disabled={busy} onClick={()=>void archiveCourse(active)}>آرشیو امن</button>}<button type="button" className="education-delete-course" disabled={busy} onClick={()=>void deleteCourse(active)}><Trash2 size={16}/> حذف دوره</button></>}<button type="button" className="refresh-btn" onClick={()=>setSelected(null)}>بستن</button></div></div>
   {active.description&&<p>{active.description}</p>}
   <h3 style={{marginTop:18}}>جلسات و کلاس‌ها</h3>
   {courseSessions.length===0?<p className="demo-note">هنوز جلسه‌ای برای این دوره برنامه‌ریزی نشده است.</p>:courseSessions.map(s=><article className="announcement-row education-session-card" key={s.id}><div className="notice-icon"><Video size={20}/></div><div style={{flex:1}}><strong>{s.title} {s.status==='cancelled'?'(لغوشده)':''}</strong><p>{formatPersianDateTime(s.starts_at)} · {s.capacity===null?'ظرفیت نامحدود':`ظرفیت: ${s.capacity.toLocaleString('fa-IR')} نفر`}` · ثبت‌نام‌شده: ${(enrollmentCounts[s.id]||0).toLocaleString('fa-IR')} · باقی‌مانده: ${s.capacity===null?'نامحدود':Math.max(0,s.capacity-(enrollmentCounts[s.id]||0)).toLocaleString('fa-IR')}`</p>{canManage&&<><div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:6}}><button type="button" className="small-outline" disabled={busy} onClick={()=>void editSession(s)}>ویرایش جلسه</button>{s.status!=='cancelled'&&s.status!=='completed'&&<button type="button" className="small-outline" disabled={busy} onClick={()=>void cancelSession(s)}>لغو جلسه</button>}{s.status==='completed'&&<button type="button" className="small-outline" disabled={adminLoading} onClick={()=>{setAdminTab('certificates');void issueCertificates(s.id)}}>صدور گواهی</button>}</div><p className="demo-note">شرکت‌کنندگان: {(participantNames[s.id]||[]).join('، ')||'هنوز ثبت‌نامی وجود ندارد'}</p></>}{(canManage||enrolledSessions.includes(s.id))&&s.meeting_url&&<a href={s.meeting_url} target="_blank" rel="noreferrer">پیوند جایگزین جلسه</a>}</div><button type="button" className="small-outline" disabled={busy} onClick={()=>setJoiningSession(s)}>ورود به کلاس</button>{!canManage&&enrolledSessions.includes(s.id)&&<button type="button" className="small-outline" disabled={busy} onClick={()=>void cancelEnrollment(s.id)}>لغو ثبت‌نام اختیاری</button>}</article>)}
   {canManage&&<form onSubmit={createSession} className="admin-vendor-pending" style={{marginTop:16}}>
    <div className="admin-vendor-heading"><CalendarClock/><div><h4>زمان‌بندی جلسه جدید</h4><p>پیوند اتاق ویدئوکنفرانس را پس از آماده‌سازی سرویس وارد کنید.</p></div></div>
    <div className="admin-vendor-fields">
     <div><label>دوره آموزشی</label><select required value={selected||''} onChange={e=>setSelected(e.target.value||null)}><option value="" disabled>انتخاب دوره</option>{courses.filter(course=>course.status!=='archived').map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></div>
     <div><label>عنوان جلسه</label><input required minLength={3} value={sessionTitle} onChange={e=>setSessionTitle(e.target.value)} placeholder="عنوان کلاس"/></div>
     <div><label>تاریخ و ساعت شروع</label><input required type="text" inputMode="text" placeholder="۱۴۰۵/۰۹/۲۳ ۱۴:۳۰" value={startsAt} onChange={e=>setStartsAt(e.target.value)} aria-label="تاریخ و ساعت شروع به شمسی"/></div>
     <div><label>تاریخ و ساعت پایان</label><input required type="text" inputMode="text" placeholder="۱۴۰۵/۰۹/۲۳ ۱۵:۳۰" value={endsAt} onChange={e=>setEndsAt(e.target.value)} aria-label="تاریخ و ساعت پایان به شمسی"/></div>
     <div><label>پیوند کلاس آنلاین</label><input type="url" dir="ltr" value={meetingUrl} onChange={e=>setMeetingUrl(e.target.value)} placeholder="https://..."/></div>
     <div><label>ظرفیت ثبت‌نام (اختیاری)</label><input type="number" min="1" max="10000" step="1" value={sessionCapacity} onChange={e=>setSessionCapacity(e.target.value)} placeholder="خالی = نامحدود"/></div>
    </div>
    <p className="vendor-note">کلاس زنده بدون ضبط یا ذخیره ویدئویی برگزار می‌شود.</p>
    <button className="primary-btn" disabled={busy||!selected||!courses.some(course=>course.id===selected&&course.status!=='archived')||!sessionTitle.trim()}><Plus size={17}/> ثبت جلسه</button>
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
   {courseMaterials.length===0?<p className="demo-note">هنوز منبع آموزشی منتشر نشده است.</p>:courseMaterials.map(m=><article className="announcement-row education-material-card" key={m.id}><div className="notice-icon"><FileText size={20}/></div><div style={{flex:1}}><strong>{m.title}</strong><p><a href={m.resource_url} target="_blank" rel="noreferrer">بازکردن منبع آموزشی</a> · {m.is_published?'منتشرشده':'پیش‌نویس'}</p></div>{canManage&&<div style={{display:'flex',gap:6}}><button type="button" className="small-outline" onClick={()=>void editMaterial(m)}>ویرایش</button><button type="button" className="small-outline" onClick={()=>void toggleMaterialPublication(m)}>{m.is_published?'عدم انتشار':'انتشار'}</button></div>}</article>)}
  </section>}
  {joiningSession&&<LiveClassRoom sessionId={joiningSession.id} sessionTitle={joiningSession.title} onClose={()=>setJoiningSession(null)}/>}
  {(error||notice)&&<div className={error?'message error-message':'message success-message'}>{error||notice}</div>}
  <p className="demo-note">کلاس‌ها به‌صورت زنده برگزار می‌شوند و ضبط یا ذخیره ویدئویی در این نسخه فعال نیست.</p>
 </section>
}


export function EducationCertificateVerification({token}:{token:string}) {
 const [result,setResult]=useState<{is_valid:boolean;participant_name:string;course_title:string;session_title:string;issued_at:string}|null>(null)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 useEffect(()=>{
  let active=true
  if(!supabase){setError('اتصال سامانه در دسترس نیست.');setLoading(false);return}
  void supabase.rpc('education_verify_certificate',{p_token:token}).then(({data,error})=>{
   if(!active)return
   if(error)setError('اعتبارسنجی در حال حاضر انجام نشد.')
   else setResult((data||[])[0]||{is_valid:false,participant_name:'',course_title:'',session_title:'',issued_at:''})
   setLoading(false)
  })
  return ()=>{active=false}
 },[token])
 return <main className="panel" dir="rtl" style={{maxWidth:680,margin:'32px auto',padding:24}}>
  <h1>اعتبارسنجی گواهی آموزشی شهروند مدنی</h1>
  {loading?<p>در حال بررسی گواهی…</p>:error?<p className="message error-message">{error}</p>:result?.is_valid?<div className="message success-message"><strong>این گواهی معتبر است.</strong><p>نام شرکت‌کننده: {result.participant_name}</p><p>دوره: {result.course_title}</p><p>جلسه: {result.session_title}</p><p>تاریخ صدور: {formatPersianDate(result.issued_at)}</p></div>:<p className="message error-message">این گواهی پیدا نشد یا اعتبار آن لغو شده است.</p>}
  <p className="demo-note">این صفحه فقط نتیجه اعتبارسنجی و اطلاعات محدود گواهی را نمایش می‌دهد.</p>
 </main>
}
