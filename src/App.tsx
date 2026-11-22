import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { ShieldCheck, Users, LogOut, CheckCircle2, Clock3, RefreshCw } from 'lucide-react'

type Profile = {
  id: string
  display_name: string
  role: 'employee' | 'admin' | 'hospital_management' | 'hospital_president'
  is_active: boolean
  first_name: string | null
  last_name: string | null
  department: string | null
  job_title: string | null
  avatar_path: string | null
  created_at: string
}
type PendingEmployee = Pick<Profile, 'id' | 'display_name' | 'first_name' | 'last_name' | 'department' | 'job_title' | 'avatar_path' | 'created_at'>
type AuthMode = 'login' | 'signup' | 'recovery' | 'new-password'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [pending, setPending] = useState<PendingEmployee[]>([])
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [department, setDepartment] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadProfile = useCallback(async (user: User) => {
    if (!supabase) return
    const { data, error: profileError } = await supabase
      .from('employee_profiles')
      .select('id,display_name,role,is_active,first_name,last_name,department,job_title,avatar_path,created_at')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) {
      setError('دریافت اطلاعات حساب انجام نشد. دسترسی جدول employee_profiles را بررسی کنید.')
      setProfile(null)
      return
    }
    setProfile(data as Profile | null)
    if (!data) setError('پروفایل این حساب در سامانه پیدا نشد. با مدیر سامانه تماس بگیرید.')
  }, [])

  const loadPending = useCallback(async () => {
    if (!supabase) return
    const { data, error: listError } = await supabase
      .from('employee_profiles')
      .select('id,display_name,first_name,last_name,department,job_title,avatar_path,created_at')
      .eq('role', 'employee')
      .eq('is_active', false)
      .order('created_at', { ascending: true })
    if (listError) setError('دریافت فهرست کارکنان در انتظار تأیید انجام نشد.')
    else setPending((data || []) as PendingEmployee[])
  }, [])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    const client = supabase
    const hydrate = async (current: Session | null) => {
      setSession(current)
      if (current?.user) await loadProfile(current.user)
      else { setProfile(null); setPending([]) }
      setLoading(false)
    }
    void client.auth.getSession().then(({ data }) => hydrate(data.session))
    const { data: listener } = client.auth.onAuthStateChange((event, current) => {
      if (event === 'PASSWORD_RECOVERY') setMode('new-password')
      window.setTimeout(() => { void hydrate(current) }, 0)
    })
    if (new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery') setMode('new-password')
    return () => listener.subscription.unsubscribe()
  }, [loadProfile])

  useEffect(() => {
    if (profile?.role === 'admin') void loadPending()
  }, [profile, loadPending])

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('اتصال Supabase تنظیم نشده است.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { display_name: email.trim().split('@')[0] } },
        })
        if (authError) throw authError
        if (data.session && data.user) {
          setSession(data.session)
          await loadProfile(data.user)
          setNotice('حساب اولیه ساخته شد. لطفاً اطلاعات پرسنلی و عکس خود را تکمیل کنید.')
        } else {
          setNotice('ثبت‌نام اولیه انجام شد. لینک تأیید به ایمیل شما ارسال می‌شود؛ پس از تأیید، وارد شوید و ثبت‌نام پرسنلی را تکمیل کنید.')
        }
      } else if (mode === 'recovery') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (authError) throw authError
        setNotice('اگر حسابی با این ایمیل وجود داشته باشد، راهنمای بازیابی رمز عبور ارسال خواهد شد.')
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (authError) throw authError
        setSession(data.session)
        await loadProfile(data.user)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'عملیات انجام نشد. دوباره تلاش کنید.')
    } finally { setBusy(false) }
  }

  const updatePassword = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) throw updateError
      setNotice('رمز عبور با موفقیت تغییر کرد. اکنون می‌توانید وارد شوید.')
      await supabase.auth.signOut()
      setSession(null); setProfile(null); setMode('login'); setNewPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'تغییر رمز انجام نشد.') }
    finally { setBusy(false) }
  }

  const submitEmployeeRegistration = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !session?.user) return
    if (!photo) { setError('بارگذاری عکس پرسنلی الزامی است.'); return }
    if (photo.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) {
      setError('عکس باید JPG، PNG یا WebP و حداکثر ۵ مگابایت باشد.'); return
    }
    setBusy(true); setError(''); setNotice('')
    let objectPath = ''
    try {
      const extension = photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg'
      objectPath = session.user.id + '/' + crypto.randomUUID() + '.' + extension
      const { error: uploadError } = await supabase.storage.from('employee-profile-photos').upload(objectPath, photo, { contentType: photo.type, upsert: false })
      if (uploadError) throw uploadError
      const { error: rpcError } = await supabase.rpc('submit_employee_registration', {
        p_first_name: firstName.trim(),
        p_last_name: lastName.trim(),
        p_department: department.trim(),
        p_job_title: jobTitle.trim(),
        p_avatar_path: objectPath,
      })
      if (rpcError) throw rpcError
      await loadProfile(session.user)
      setNotice('اطلاعات پرسنلی ارسال شد. حساب شما پس از بررسی مدیر فعال می‌شود.')
      setPhoto(null)
    } catch (err) {
      if (objectPath) await supabase.storage.from('employee-profile-photos').remove([objectPath])
      setError(err instanceof Error ? err.message : 'ثبت اطلاعات پرسنلی انجام نشد.')
    } finally { setBusy(false) }
  }

  const approve = async (id: string) => {
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    const { error: approveError } = await supabase
      .from('employee_profiles')
      .update({ is_active: true })
      .eq('id', id)
      .eq('role', 'employee')
    if (approveError) setError('فعال‌سازی حساب انجام نشد. مجوزهای مدیر را بررسی کنید.')
    else { setNotice('حساب کارمند با موفقیت تأیید شد.'); await loadPending() }
    setBusy(false)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setPending([]); setMode('login')
  }

  if (!supabase) return <AuthShell><AuthHeader/><h1>اتصال سامانه تنظیم نشده است</h1><p>متغیرهای VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY را در تنظیمات میزبان وارد کنید.</p></AuthShell>
  if (loading) return <AuthShell><AuthHeader/><p>در حال بررسی وضعیت حساب…</p></AuthShell>

  if (mode === 'new-password' && session) return <AuthShell>
    <AuthHeader/>
    <form className="auth-form" onSubmit={updatePassword}>
      <h1>تعیین رمز عبور جدید</h1>
      <label>رمز عبور جدید</label>
      <input type="password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="حداقل ۸ کاراکتر"/>
      <button className="primary-btn" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : 'ذخیره رمز عبور'}</button>
    </form>
    <Messages error={error} notice={notice}/>
  </AuthShell>

  if (!session || !profile) return <AuthShell>
    <AuthHeader/>
    <div className="auth-tabs">
      <button className={mode === 'login' ? 'selected' : ''} onClick={() => {setMode('login');setError('');setNotice('')}}>ورود</button>
      <button className={mode === 'signup' ? 'selected' : ''} onClick={() => {setMode('signup');setError('');setNotice('')}}>ثبت‌نام کارکنان</button>
    </div>
    <form className="auth-form" onSubmit={submitAuth}>
      <h1>{mode === 'signup' ? 'ایجاد حساب کارمند' : mode === 'recovery' ? 'بازیابی رمز عبور' : 'ورود به سامانه'}</h1>
      <label>ایمیل</label>
      <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com"/>
      {mode !== 'recovery' && <><label>رمز عبور</label><input type="password" required minLength={mode === 'signup' ? 8 : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="رمز عبور"/></>}
      <button className="primary-btn" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : mode === 'signup' ? 'ثبت‌نام اولیه' : mode === 'recovery' ? 'ارسال راهنمای بازیابی' : 'ورود'}</button>
      {mode === 'login' && <button type="button" className="text-action" onClick={() => {setMode('recovery');setError('');setNotice('')}}>بازیابی رمز عبور</button>}
      {mode === 'recovery' && <button type="button" className="text-action" onClick={() => setMode('login')}>بازگشت به ورود</button>}
    </form>
    <Messages error={error} notice={notice}/>
  </AuthShell>

  if (profile.role !== 'admin' && !profile.is_active) {
    const registrationComplete = Boolean(profile.first_name && profile.last_name && profile.department && profile.job_title && profile.avatar_path)
    if (!registrationComplete) return <AuthShell>
      <AuthHeader/>
      <div className="pending-banner"><Clock3/> برای ارسال درخواست عضویت، اطلاعات پرسنلی و عکس خود را تکمیل کنید.</div>
      <form className="auth-form" onSubmit={submitEmployeeRegistration}>
        <h1>تکمیل ثبت‌نام کارکنان</h1>
        <label>نام</label><input required maxLength={80} value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="نام"/>
        <label>نام خانوادگی</label><input required maxLength={100} value={lastName} onChange={e => setLastName(e.target.value)} placeholder="نام خانوادگی"/>
        <label>بخش محل خدمت</label><input required maxLength={120} value={department} onChange={e => setDepartment(e.target.value)} placeholder="مثلاً اورژانس"/>
        <label>عنوان شغلی</label><input required maxLength={120} value={jobTitle} onChange={e => setJobTitle(e.target.value)} placeholder="مثلاً پرستار"/>
        <label>عکس پرسنلی (JPG، PNG یا WebP؛ حداکثر ۵ مگابایت)</label>
        <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => setPhoto(e.target.files?.[0] || null)}/>
        <button className="primary-btn" disabled={busy}>{busy ? 'در حال ارسال…' : 'ارسال برای بررسی مدیر'}</button>
      </form>
      <Messages error={error} notice={notice}/>
      <button className="text-action" onClick={signOut}>خروج از حساب</button>
    </AuthShell>
    return <AuthShell>
      <AuthHeader/>
      <div className="pending-banner"><Clock3/> ثبت‌نام شما کامل شده و حساب تا تأیید مدیر غیرفعال است.</div>
      <p>پس از تأیید مدیر، با همین ایمیل و رمز عبور وارد سامانه شوید.</p>
      <button className="text-action" onClick={signOut}>خروج از حساب</button>
      <Messages error={error} notice={notice}/>
    </AuthShell>
  }

  const isAdmin = profile.role === 'admin'
  return <div className="dashboard">
    <header className="dashboard-header">
      <AuthHeader/>
      <div className="user-chip"><span>{profile.display_name || session.user.email}</span><button onClick={signOut}><LogOut size={16}/> خروج</button></div>
    </header>
    <main className="dashboard-main">
      <div className="welcome-panel">
        <div><span className="eyebrow">جامعه دیجیتال کارکنان بیمارستان مدنی</span><h1>{isAdmin ? 'پنل مدیریت' : 'خوش آمدید'}</h1><p>{isAdmin ? 'مدیریت حساب‌ها و تأیید عضویت کارکنان' : 'حساب شما تأیید شده و دسترسی سامانه فعال است.'}</p></div>
        <ShieldCheck size={38}/>
      </div>
      {isAdmin ? <section className="admin-panel">
        <div className="section-title">
          <div><h2>کارکنان در انتظار تأیید</h2><p>فقط حساب‌هایی که ثبت‌نام پرسنلی را تکمیل کرده‌اند قابل فعال‌سازی هستند.</p></div>
          <button className="refresh-btn" onClick={() => void loadPending()}><RefreshCw size={16}/> بروزرسانی</button>
        </div>
        {pending.length === 0 ? <div className="empty-state"><CheckCircle2/><strong>در حال حاضر حسابی در انتظار تأیید نیست.</strong></div> : pending.map(item => {
          const ready = Boolean(item.first_name && item.last_name && item.department && item.job_title && item.avatar_path)
          return <div className="staff-row" key={item.id}>
            <div className="staff-icon"><Users/></div>
            <div className="staff-details"><strong>{[item.first_name,item.last_name].filter(Boolean).join(' ') || item.display_name || 'کارمند جدید'}</strong><span>{[item.department,item.job_title].filter(Boolean).join(' · ') || 'اطلاعات پرسنلی تکمیل نشده'}</span></div>
            <button className="primary-btn approve-btn" disabled={busy || !ready} onClick={() => void approve(item.id)}>{ready ? 'تأیید و فعال‌سازی' : 'در انتظار تکمیل اطلاعات'}</button>
          </div>
        })}
      </section> : <section className="admin-panel"><h2>حساب کاربری فعال است</h2><p>به سامانه شهروند مدنی خوش آمدید.</p></section>}
      <Messages error={error} notice={notice}/>
    </main>
  </div>
}

function AuthHeader() {
  return <div className="auth-brand"><div className="brand-mark"><ShieldCheck/></div><div><strong>شهروند مدنی</strong><span>سامانه جامعه دیجیتال کارکنان بیمارستان مدنی</span></div></div>
}
function AuthShell({children}: {children: ReactNode}) {
  return <main className="auth-page"><section className="auth-card">{children}</section><p className="auth-foot">شهروند مدنی · دسترسی امن کارکنان</p></main>
}
function Messages({error,notice}: {error:string;notice:string}) {
  return <>{error && <div className="message error-message">{error}</div>}{notice && <div className="message success-message">{notice}</div>}</>
}
