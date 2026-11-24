import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, BookOpenCheck, CheckCircle2, ClipboardList, GraduationCap, Lightbulb, PlusCircle, RefreshCw, ShieldCheck, Stethoscope, Users } from 'lucide-react'
import { supabase } from './lib/supabase'

type Report = {
  id: string
  author_id: string | null
  report_type: string
  title: string
  incident_description: string
  contributing_factors: string | null
  corrective_action: string
  learning_points: string | null
  department: string | null
  is_anonymous: boolean
  status: 'pending' | 'published' | 'rejected'
  created_at: string
}

const reportTypes = [
  ['medical_error', 'خطای پزشکی'],
  ['nursing_error', 'خطای پرستاری'],
  ['medication_error', 'خطای دارویی'],
  ['process_error', 'خطای فرایندی'],
  ['near_miss', 'خطای نزدیک به وقوع'],
  ['successful_experience', 'تجربه موفق'],
  ['prevention_suggestion', 'پیشنهاد پیشگیرانه'],
]

const typeLabel = (value: string) => reportTypes.find(([key]) => key === value)?.[1] || 'گزارش تجربه'
const dateLabel = (value: string) => new Date(value).toLocaleDateString('fa-IR')

export default function ClinicalLearningReports({ userId, role }: { userId: string; role: string }) {
  const [reports, setReports] = useState<Report[]>([])
  const [mode, setMode] = useState<'list' | 'form'>('list')
  const [filter, setFilter] = useState('all')
  const [reportType, setReportType] = useState('medical_error')
  const [title, setTitle] = useState('')
  const [incident, setIncident] = useState('')
  const [factors, setFactors] = useState('')
  const [action, setAction] = useState('')
  const [learning, setLearning] = useState('')
  const [department, setDepartment] = useState('')
  const [anonymous, setAnonymous] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canReview = ['admin', 'hospital_management', 'hospital_president'].includes(role)

  const loadReports = useCallback(async () => {
    if (!supabase) return
    setBusy(true)
    const query = supabase.from('clinical_learning_reports').select('*').order('created_at', { ascending: false }).limit(100)
    const { data, error: loadError } = await query
    if (loadError) setError('بارگذاری گزارش‌ها انجام نشد. لطفاً دوباره تلاش کنید.')
    else setReports((data || []) as Report[])
    setBusy(false)
  }, [])

  useEffect(() => { void loadReports() }, [loadReports])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (title.trim().length < 5 || incident.trim().length < 10 || action.trim().length < 5) {
      setError('عنوان، شرح اتفاق و اقدام اصلاحی را کامل وارد کنید.')
      return
    }
    setBusy(true); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('clinical_learning_reports').insert({
      author_id: userId,
      report_type: reportType,
      title: title.trim(),
      incident_description: incident.trim(),
      contributing_factors: factors.trim() || null,
      corrective_action: action.trim(),
      learning_points: learning.trim() || null,
      department: department.trim() || null,
      is_anonymous: anonymous,
    })
    if (insertError) setError('ثبت گزارش انجام نشد. لطفاً دوباره تلاش کنید.')
    else {
      setNotice('گزارش شما با موفقیت و برای بررسی محرمانه ثبت شد.')
      setTitle(''); setIncident(''); setFactors(''); setAction(''); setLearning(''); setDepartment('')
      setMode('list'); setFilter('mine')
      await loadReports()
    }
    setBusy(false)
  }

  const review = async (id: string, status: 'published' | 'rejected') => {
    if (!supabase || !canReview) return
    setBusy(true); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('clinical_learning_reports')
      .update({ status, reviewer_id: userId, reviewed_at: new Date().toISOString() }).eq('id', id)
    if (updateError) setError('تغییر وضعیت گزارش انجام نشد.')
    else { setNotice(status === 'published' ? 'درس‌آموخته برای همکاران منتشر شد.' : 'گزارش رد شد و منتشر نخواهد شد.'); await loadReports() }
    setBusy(false)
  }

  const visible = reports.filter(r => filter === 'all' ? r.status === 'published' : filter === 'mine' ? r.author_id === userId : canReview && r.status === 'pending')
  const counts = { published: reports.filter(r => r.status === 'published').length, pending: reports.filter(r => r.status === 'pending').length }

  return <section className="panel clinical-reports">
    <div className="panel-title">
      <div><h2>مرکز ثبت تجربه و خطا</h2><p>گزارش محرمانه، تحلیل حرفه‌ای، یادگیری سازمانی</p></div>
      <div className="form-icon"><ShieldCheck/></div>
    </div>
    <div className="clinical-hero">
      <div className="clinical-hero-heading"><div><h3>یادگیری از تجربه‌ها، برای ایمنی بیشتر</h3><p>ثبت خطا، اتفاق نزدیک به وقوع و تجربه‌های موفق؛ بدون سرزنش و با هدف پیشگیری</p></div><ShieldCheck size={34}/></div>
      <div className="clinical-hero-actions">
        <button type="button" onClick={() => { setMode('form'); setError(''); setNotice('') }}><PlusCircle size={18}/> ثبت گزارش جدید</button>
        <button type="button" className="clinical-refresh" onClick={() => void loadReports()} disabled={busy}><RefreshCw size={17}/> به‌روزرسانی</button>
      </div>
    </div>

    <div className="clinical-feature-grid">
      <button type="button" onClick={() => { setReportType('medical_error'); setMode('form'); setError(''); setNotice('') }}><AlertTriangle/><strong>ثبت خطای پزشکی یا پرستاری</strong><span>شرح اتفاق، عوامل مؤثر و اقدام اصلاحی</span></button>
      <button type="button" onClick={() => { setReportType('successful_experience'); setMode('form'); setError(''); setNotice('') }}><Lightbulb/><strong>ثبت تجربه موفق</strong><span>روش‌های مؤثر و تجربه‌های قابل انتقال</span></button>
      <button type="button" onClick={() => { setMode('list'); setFilter('all'); setError(''); setNotice('') }}><GraduationCap/><strong>درس‌آموخته‌های همکاران</strong><span>مطالعه تجربه‌های تأییدشده</span></button>
    </div>

    {error && <div className="clinical-alert error">{error}</div>}
    {notice && <div className="clinical-alert success">{notice}</div>}

    {mode === 'form' ? <form className="clinical-form" onSubmit={submit}>
      <div className="clinical-form-heading"><h3>ثبت گزارش تازه</h3><p>لطفاً از درج نام بیمار، شماره پرونده یا هرگونه اطلاعات شناسایی بیمار خودداری کنید.</p></div>
      <label>نوع گزارش<select value={reportType} onChange={e => setReportType(e.target.value)}>{reportTypes.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>عنوان گزارش<input value={title} onChange={e => setTitle(e.target.value)} placeholder="مثلاً: پیشگیری از تکرار خطای دارویی" maxLength={160} required/></label>
      <label>شرح اتفاق؛ چه اتفاقی افتاد؟<textarea value={incident} onChange={e => setIncident(e.target.value)} rows={4} placeholder="شرح دقیق و بدون اطلاعات هویتی بیمار..." required/></label>
      <label>علت یا عوامل مؤثر (اختیاری)<textarea value={factors} onChange={e => setFactors(e.target.value)} rows={3} placeholder="چه عواملی در بروز اتفاق نقش داشتند؟"/></label>
      <label>اقدام انجام‌شده؛ چگونه حل شد؟<textarea value={action} onChange={e => setAction(e.target.value)} rows={4} placeholder="چه اقدامی انجام شد و مشکل چگونه مدیریت شد؟" required/></label>
      <label>نتیجه و درس‌آموخته برای همکاران (اختیاری)<textarea value={learning} onChange={e => setLearning(e.target.value)} rows={3} placeholder="دیگران از این تجربه چه چیزی یاد بگیرند؟"/></label>
      <label>بخش یا واحد مربوطه (اختیاری)<input value={department} onChange={e => setDepartment(e.target.value)} placeholder="مثلاً اورژانس، ICU، داخلی..."/></label>
      <label className="clinical-anonymous"><input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)}/><span><strong>ثبت به‌صورت گمنام</strong><small>نام شما در گزارش منتشرشده برای سایر همکاران نمایش داده نمی‌شود.</small></span></label>
      <div className="clinical-form-note"><ShieldCheck size={18}/> گزارش ابتدا برای بررسی محرمانگی و ایمنی به مسئولان تعیین‌شده ارسال می‌شود.</div>
      <div className="clinical-form-actions"><button type="submit" disabled={busy}>{busy ? 'در حال ثبت...' : 'ثبت گزارش برای بررسی'}</button><button type="button" className="secondary" onClick={() => setMode('list')}>انصراف</button></div>
    </form> : <>
      <div className="clinical-section-heading"><div><h3>گزارش‌ها و درس‌آموخته‌ها</h3><p>تجربه‌های منتشرشده برای استفاده همه همکاران</p></div><BookOpenCheck/></div>
      <div className="clinical-tabs">
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>درس‌آموخته‌ها ({counts.published})</button>
        <button className={filter === 'mine' ? 'active' : ''} onClick={() => setFilter('mine')}>گزارش‌های من</button>
        {canReview && <button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>در انتظار بررسی ({counts.pending})</button>}
      </div>
      {visible.length === 0 ? <div className="clinical-empty"><ClipboardList size={34}/><strong>گزارشی برای نمایش وجود ندارد</strong><span>{filter === 'pending' ? 'در حال حاضر گزارشی در انتظار بررسی نیست.' : 'اولین تجربه یا درس‌آموخته را ثبت کنید تا این بخش پربارتر شود.'}</span></div> :
        <div className="clinical-report-list">{visible.map(report => <article className="clinical-report-card" key={report.id}>
          <div className="clinical-report-meta"><span className="clinical-type">{typeLabel(report.report_type)}</span><span>{report.is_anonymous ? 'گمنام' : 'همکار مدنی'} · {dateLabel(report.created_at)}</span></div>
          <h4>{report.title}</h4>
          {report.department && <small>واحد: {report.department}</small>}
          <div className="clinical-report-block"><strong>شرح اتفاق</strong><p>{report.incident_description}</p></div>
          {report.contributing_factors && <div className="clinical-report-block"><strong>علت یا عوامل مؤثر</strong><p>{report.contributing_factors}</p></div>}
          <div className="clinical-report-block solution"><strong>اقدام انجام‌شده و نحوه حل</strong><p>{report.corrective_action}</p></div>
          {report.learning_points && <div className="clinical-report-block learning"><strong>درس‌آموخته برای همکاران</strong><p>{report.learning_points}</p></div>}
          {canReview && report.status === 'pending' && <div className="clinical-review-actions"><button disabled={busy} onClick={() => void review(report.id, 'published')}><CheckCircle2 size={16}/> تأیید و انتشار</button><button disabled={busy} className="reject" onClick={() => void review(report.id, 'rejected')}>رد گزارش</button></div>}
          {report.status === 'pending' && <small className="clinical-pending">در انتظار بررسی محرمانگی و انتشار</small>}
          {report.status === 'rejected' && <small className="clinical-rejected">منتشر نشده</small>}
        </article>)}</div>}
    </>}
    <div className="clinical-process"><h3>مسیر بررسی گزارش</h3><ol><li>ثبت گزارش توسط همکار</li><li>بررسی محرمانگی و حذف اطلاعات هویتی بیمار</li><li>بررسی تخصصی توسط مسئول تعیین‌شده</li><li>انتشار درس‌آموخته برای سایر کارکنان</li></ol></div>
    <div className="clinical-safety-note"><ShieldCheck size={18}/><span>این بخش برای یادگیری و پیشگیری است و جایگزین مسیر رسمی اعلام خطر فوری یا گزارش‌دهی بالینی بیمارستان نیست.</span></div>
  </section>
}
