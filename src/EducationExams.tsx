import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { BookCheck, CheckCircle2, ClipboardList, Plus, Send, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'

type ExamCourse = { id:string; title:string; status:string }
type Exam = { id:string; course_id:string; title:string; description:string; duration_minutes:number; passing_score:number; status:'draft'|'published'|'archived' }
type Question = { id:string; exam_id:string; question_text:string; option_a:string; option_b:string; option_c:string; option_d:string; sort_order:number }
type Attempt = { id:string; exam_id:string; status:'in_progress'|'submitted'; score:number|null; correct_count:number|null; total_questions:number|null; submitted_at:string|null }
type Props = { userId:string; canManage:boolean; courses:ExamCourse[] }
const letters=['A','B','C','D'] as const
const optionKey=(letter:string)=>({A:'option_a',B:'option_b',C:'option_c',D:'option_d'} as const)[letter as 'A'|'B'|'C'|'D']

export default function EducationExams({userId,canManage,courses}:Props) {
 const [exams,setExams]=useState<Exam[]>([])
 const [attempts,setAttempts]=useState<Attempt[]>([])
 const [questions,setQuestions]=useState<Question[]>([])
 const [selectedExam,setSelectedExam]=useState<Exam|null>(null)
 const [attempt,setAttempt]=useState<Attempt|null>(null)
 const [answers,setAnswers]=useState<Record<string,string>>({})
 const [courseId,setCourseId]=useState('')
 const [title,setTitle]=useState('')
 const [description,setDescription]=useState('')
 const [duration,setDuration]=useState('20')
 const [passing,setPassing]=useState('60')
 const [questionText,setQuestionText]=useState('')
 const [options,setOptions]=useState(['','','',''])
 const [correct,setCorrect]=useState('A')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [result,setResult]=useState<{score:number;correct_count:number;total_questions:number;passed:boolean}|null>(null)
 const courseNames=useMemo(()=>Object.fromEntries(courses.map(c=>[c.id,c.title])),[courses])

 const load=async()=>{
  if(!supabase){setError('اتصال پایگاه داده در دسترس نیست.');setLoading(false);return}
  setLoading(true);setError('')
  const [er,ar]=await Promise.all([
   supabase.from('education_exams').select('*').order('created_at',{ascending:false}),
   supabase.from('education_exam_attempts').select('id,exam_id,status,score,correct_count,total_questions,submitted_at').eq('user_id',userId)
  ])
  if(er.error||ar.error){setError('دریافت آزمون‌ها انجام نشد: '+(er.error||ar.error)?.message);setLoading(false);return}
  setExams((er.data||[]) as Exam[]);setAttempts((ar.data||[]) as Attempt[]);setLoading(false)
 }
 useEffect(()=>{void load()},[userId])

 const createExam=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!canManage)return
  const mins=Number(duration),score=Number(passing)
  if(!courseId||title.trim().length<3||!Number.isInteger(mins)||mins<1||mins>300||!Number.isInteger(score)||score<0||score>100){setError('اطلاعات آزمون را بررسی کنید.');return}
  setBusy(true);setError('');setNotice('')
  const {data,error}=await supabase.from('education_exams').insert({course_id:courseId,title:title.trim(),description:description.trim(),duration_minutes:mins,passing_score:score,status:'draft',created_by:userId}).select('*').single()
  if(error)setError('ساخت آزمون ناموفق بود: '+error.message)
  else{setExams(old=>[data as Exam,...old]);setSelectedExam(data as Exam);setTitle('');setDescription('');setNotice('آزمون ساخته شد. اکنون سؤال‌های چهارگزینه‌ای را اضافه کنید.')}
  setBusy(false)
 }
 const openExam=async(exam:Exam)=>{
  if(!supabase)return
  setSelectedExam(exam);setQuestions([]);setAttempt(null);setResult(null);setAnswers({});setError('');setNotice('')
  const [qr,ar]=await Promise.all([
   supabase.from('education_exam_questions').select('id,exam_id,question_text,option_a,option_b,option_c,option_d,sort_order').eq('exam_id',exam.id).order('sort_order'),
   supabase.from('education_exam_attempts').select('id,exam_id,status,score,correct_count,total_questions,submitted_at').eq('exam_id',exam.id).eq('user_id',userId).maybeSingle()
  ])
  if(qr.error){setError('دریافت سؤال‌ها ناموفق بود: '+qr.error.message);return}
  setQuestions((qr.data||[]) as Question[])
  if(!ar.error&&ar.data){const a=ar.data as Attempt;setAttempt(a);if(a.status==='in_progress'){const rr=await supabase.from('education_exam_responses').select('question_id,selected_option').eq('attempt_id',a.id);if(!rr.error)setAnswers(Object.fromEntries((rr.data||[]).map(x=>[x.question_id,x.selected_option])))}}
 }
 const addQuestion=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!canManage||!selectedExam)return
  if(questionText.trim().length<3||options.some(x=>!x.trim())){setError('متن سؤال و هر چهار گزینه را کامل کنید.');return}
  setBusy(true);setError('');setNotice('')
  const {data,error}=await supabase.from('education_exam_questions').insert({exam_id:selectedExam.id,question_text:questionText.trim(),option_a:options[0].trim(),option_b:options[1].trim(),option_c:options[2].trim(),option_d:options[3].trim(),sort_order:questions.length+1}).select('id,exam_id,question_text,option_a,option_b,option_c,option_d,sort_order').single()
  if(error){setError('ثبت سؤال انجام نشد: '+error.message);setBusy(false);return}
  const key=await supabase.from('education_exam_answer_key').insert({question_id:data.id,correct_option:correct})
  if(key.error){setError('سؤال ثبت شد اما کلید پاسخ ذخیره نشد؛ این سؤال را حذف نکنید و با پشتیبانی بررسی کنید: '+key.error.message);setBusy(false);return}
  setQuestions(old=>[...old,data as Question]);setQuestionText('');setOptions(['','','','']);setCorrect('A');setNotice('سؤال چهارگزینه‌ای ثبت شد.');setBusy(false)
 }
 const publish=async()=>{
  if(!supabase||!selectedExam||!canManage)return
  if(questions.length===0){setError('برای انتشار، حداقل یک سؤال لازم است.');return}
  setBusy(true);const {data,error}=await supabase.from('education_exams').update({status:'published'}).eq('id',selectedExam.id).select('*').single()
  if(error)setError('انتشار آزمون انجام نشد: '+error.message)
  else{setSelectedExam(data as Exam);setExams(old=>old.map(x=>x.id===selectedExam.id?data as Exam:x));setNotice('آزمون برای مخاطبان دوره منتشر شد.')}
  setBusy(false)
 }
 const start=async()=>{
  if(!supabase||!selectedExam)return
  setBusy(true);setError('')
  const {data,error}=await supabase.from('education_exam_attempts').insert({exam_id:selectedExam.id,user_id:userId,status:'in_progress'}).select('*').single()
  if(error){
   const existing=await supabase.from('education_exam_attempts').select('*').eq('exam_id',selectedExam.id).eq('user_id',userId).maybeSingle()
   if(existing.data){setAttempt(existing.data as Attempt);if(existing.data.status==='in_progress'){const rr=await supabase.from('education_exam_responses').select('question_id,selected_option').eq('attempt_id',existing.data.id);if(!rr.error)setAnswers(Object.fromEntries((rr.data||[]).map(x=>[x.question_id,x.selected_option])))}}
   else setError('شروع آزمون انجام نشد: '+error.message)
  }else setAttempt(data as Attempt)
  setBusy(false)
 }
 const choose=async(questionId:string,letter:string)=>{
  if(!supabase||!attempt||attempt.status!=='in_progress')return
  setAnswers(old=>({...old,[questionId]:letter}))
  const {error}=await supabase.from('education_exam_responses').upsert({attempt_id:attempt.id,question_id:questionId,selected_option:letter,updated_at:new Date().toISOString()},{onConflict:'attempt_id,question_id'})
  if(error)setError('ذخیره پاسخ انجام نشد: '+error.message)
 }
 const submit=async()=>{
  if(!supabase||!attempt||attempt.status!=='in_progress')return
  if(questions.some(q=>!answers[q.id])){setError('برای تحویل آزمون باید به همه سؤال‌ها پاسخ دهید.');return}
  if(!window.confirm('پس از تحویل، امکان تغییر پاسخ‌ها وجود ندارد. آزمون تحویل داده شود؟'))return
  setBusy(true);setError('')
  const {data:grade,error}=await supabase.rpc('education_submit_exam_attempt',{p_attempt_id:attempt.id})
  if(error){setError('تصحیح آزمون انجام نشد: '+error.message);setBusy(false);return}
  const row=Array.isArray(grade)?grade[0]:grade
  setResult(row);setAttempt(old=>old?{...old,status:'submitted',score:row.score,correct_count:row.correct_count,total_questions:row.total_questions}:old)
  await load();setBusy(false)
 }
 const close=()=>{setSelectedExam(null);setAttempt(null);setQuestions([]);setAnswers({});setResult(null);setError('');setNotice('')}

 return <section className="education-exams" dir="rtl">
  <div className="education-exams-heading"><div className="education-exams-icon"><BookCheck size={24}/></div><div><span>ارزیابی و سنجش یادگیری</span><h3>آزمون‌های چهارگزینه‌ای</h3><p>آزمون‌های رسمی دوره‌ها با ثبت پاسخ و کارنامه شخصی</p></div></div>
  {canManage&&<form className="education-exam-create" onSubmit={createExam}>
   <h4><Plus size={18}/> ساخت آزمون جدید</h4>
   <div className="education-exam-fields">
    <label>دوره مرتبط<select required value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="">انتخاب دوره</option>{courses.filter(c=>c.status!=='archived').map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
    <label>عنوان آزمون<input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثلاً آزمون پایان دوره CPR"/></label>
    <label>مدت آزمون (دقیقه)<input type="number" min="1" max="300" value={duration} onChange={e=>setDuration(e.target.value)}/></label>
    <label>حداقل نمره قبولی<input type="number" min="0" max="100" value={passing} onChange={e=>setPassing(e.target.value)}/></label>
    <label className="wide">توضیحات<textarea rows={2} value={description} onChange={e=>setDescription(e.target.value)} placeholder="توضیحات و دستورالعمل آزمون"/></label>
   </div><button className="education-exam-primary" disabled={busy}><Plus size={17}/> ایجاد آزمون</button>
  </form>}
  {loading?<p className="demo-note">در حال دریافت آزمون‌ها…</p>:exams.length===0?<div className="education-exam-empty"><ClipboardList size={28}/><strong>هنوز آزمونی منتشر نشده است.</strong><span>پس از ایجاد آزمون توسط مسئول آموزش، اینجا نمایش داده می‌شود.</span></div>:<div className="education-exam-list">{exams.map(exam=><article className="education-exam-card" key={exam.id}><div className="education-exam-card-icon"><ClipboardList/></div><div className="education-exam-card-body"><strong>{exam.title}</strong><span>{courseNames[exam.course_id]||'دوره آموزشی'} · {exam.duration_minutes.toLocaleString('fa-IR')} دقیقه · حدنصاب {exam.passing_score.toLocaleString('fa-IR')}</span><small>{exam.status==='published'?'منتشرشده':exam.status==='draft'?'پیش‌نویس':'بایگانی‌شده'}</small></div><button type="button" className="education-exam-open" disabled={busy} onClick={()=>void openExam(exam)}>{canManage?'مدیریت آزمون':'مشاهده آزمون'}</button></article>)}</div>}
  {selectedExam&&<div className="education-exam-workspace">
   <div className="education-exam-workspace-head"><div><h4>{selectedExam.title}</h4><span>{courseNames[selectedExam.course_id]||'دوره آموزشی'} · {questions.length.toLocaleString('fa-IR')} سؤال</span></div><button type="button" className="education-exam-close" onClick={close}>بستن</button></div>
   {canManage&&selectedExam.status!=='published'&&<><form onSubmit={addQuestion} className="education-question-form"><h5>افزودن سؤال چهارگزینه‌ای</h5><label>متن سؤال<textarea required rows={3} value={questionText} onChange={e=>setQuestionText(e.target.value)} placeholder="متن سؤال را بنویسید…"/></label><div className="education-options-grid">{options.map((v,i)=><label key={i}>گزینه {letters[i]}<input required value={v} onChange={e=>setOptions(old=>old.map((x,j)=>j===i?e.target.value:x))} placeholder={'متن گزینه '+letters[i]}/></label>)}</div><label>پاسخ صحیح<select value={correct} onChange={e=>setCorrect(e.target.value)}>{letters.map(l=><option key={l} value={l}>گزینه {l}</option>)}</select></label><button className="education-exam-primary" disabled={busy}><Plus size={17}/> ثبت سؤال</button></form><button type="button" className="education-exam-publish" disabled={busy||questions.length===0} onClick={()=>void publish()}><ShieldCheck size={17}/> انتشار آزمون</button></>}
   {canManage&&questions.length>0&&<div className="education-question-preview"><h5>سؤال‌های ثبت‌شده</h5>{questions.map((q,i)=><div key={q.id}><strong>{(i+1).toLocaleString('fa-IR')}. {q.question_text}</strong><p>{q.option_a} · {q.option_b} · {q.option_c} · {q.option_d}</p></div>)}</div>}
   {!canManage&&selectedExam.status==='published'&&<>{attempt?.status==='submitted'?<div className="education-exam-result"><CheckCircle2/><strong>کارنامه آزمون</strong><b>{(attempt.score??0).toLocaleString('fa-IR')} از ۱۰۰</b><span>{(attempt.correct_count??0).toLocaleString('fa-IR')} پاسخ صحیح از {(attempt.total_questions??questions.length).toLocaleString('fa-IR')}</span><strong>{(attempt.score??0)>=selectedExam.passing_score?'قبول':'نیازمند تلاش مجدد'}</strong></div>:!attempt?<div className="education-exam-start"><p>{selectedExam.description||'با انتخاب شروع آزمون، پاسخ‌گویی شما آغاز می‌شود.'}</p><button type="button" className="education-exam-primary" disabled={busy||questions.length===0} onClick={()=>void start()}>شروع آزمون</button></div>:<div className="education-exam-taking"><p>مدت مجاز: {selectedExam.duration_minutes.toLocaleString('fa-IR')} دقیقه · پاسخ‌ها هنگام انتخاب ذخیره می‌شوند.</p>{questions.map((q,i)=><fieldset key={q.id} className="education-exam-question"><legend>{(i+1).toLocaleString('fa-IR')}. {q.question_text}</legend>{letters.map(l=><label key={l} className={answers[q.id]===l?'is-picked':''}><input type="radio" name={q.id} checked={answers[q.id]===l} onChange={()=>void choose(q.id,l)}/><b>{l}</b><span>{q[optionKey(l)]}</span></label>)}</fieldset>)}<button type="button" className="education-exam-submit" disabled={busy||questions.some(q=>!answers[q.id])} onClick={()=>void submit()}><Send size={17}/> تحویل و تصحیح آزمون</button></div>}</>}
  </div>}
  {(error||notice)&&<p className={error?'message error-message':'message success-message'}>{error||notice}</p>}
 </section>
}
