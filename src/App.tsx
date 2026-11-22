import { FormEvent, useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { ShieldCheck, Users, LogOut, LockKeyhole, Mail, CheckCircle2, Clock3, RefreshCw } from 'lucide-react'

type Profile = {
  id: string
  email: string
  full_name: string | null
  role: 'admin' | 'staff'
  approved: boolean
}

type AuthMode = 'login' | 'signup' | 'recovery' | 'new-password'

const ADMIN_EMAIL = 'tabrizlialtay@gmail.com'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [pending, setPending] = useState<Profile[]>([])
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [configured, setConfigured] = useState(Boolean(supabase))

  const loadProfile = useCallback(async (user: User) => {
    if (!supabase) return
    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('id,email,full_name,role,approved')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) {
      setError('خواندن پروفایل ممکن نیست. ابتدا Migration مربوط به profiles را در Supabase اجرا کنید.')
      setProfile(null)
      return
    }
    setProfile(data as Profile | null)
    if (!data) setError('پروفایل این حساب هنوز ساخته نشده است. Migration پروژه را بررسی کنید.')
  }, [])

  const loadPending = useCallback(async () => {
    if (!supabase) return
    const { data, error: listError } = await supabase
      .from('profiles')
      .select('id,email,full_name,role,approved')
      .eq('role', 'staff')
      .eq('approved', false)
      .order('created_at', { ascending: true })
    if (listError) setError('دریافت فهرست کارکنان در انتظار تأیید انجام نشد.')
    else setPending((data || []) as Profile[])
  }, [])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    const hydrate = async (current: Session | null) => {
      setSession(current)
      if (current?.user) await loadProfile(current.user)
      else { setProfile(null); setPending([]) }
    }
    client.auth.getSession().then(({ data }) => { void hydrate(data.session) })
    const { data: listener } = client.auth.onAuthStateChange((event, current) => {
      if (event === 'PASSWORD_RECOVERY') setMode('new-password')
      void hydrate(current)
    })
    if (new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery') {
      setMode('new-password')
    }
    return () => listener.subscription.unsubscribe()
  }, [loadProfile])

  useEffect(() => {
    if (profile?.role === 'admin') void loadPending()
  }, [profile, loadPending])

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('اتصال Supabase تنظیم نشده است. متغیرهای محیطی را بررسی کنید.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        if (email.trim().toLowerCase() === ADMIN_EMAIL) {
          setError('این نشانی برای حساب مدیر رزرو شده است و امکان ثبت‌نام کارکنان با آن وجود ندارد.')
          return
        }
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (authError) throw authError
        if (data.session) {
          setSession(data.session)
          await loadProfile(data.user!)
        }
        setNotice('ثبت‌نام انجام شد. حساب کارکنان پس از تأیید مدیر امکان ورود به بخش‌های سامانه را خواهد داشت. اگر تأیید ایمیل فعال باشد، ابتدا ایمیل خود را تأیید کنید.')
      } else if (mode === 'recovery') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setNotice('اگر حسابی با این ایمیل وجود داشته باشد، راهنمای بازیابی رمز عبور ارسال خواهد شد.')
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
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
      setMode('login'); setNewPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'تغییر رمز انجام نشد.') }
    finally { setBusy(false) }
  }

  const approve = async (id: string) => {
    if (!supabase) return
    setBusy(true); setError('')
    const { error: approveError } = await supabase.from('profiles').update({ approved: true }).eq('id', id)
    if (approveError) setError('تأیید کارمند انجام نشد. مجوزهای دیتابیس را بررسی کنید.')
    else await loadPending()
    setBusy(false)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setMode('login')
  }

  const isAdmin = profile?.role === 'admin'
  const canEnter = Boolean(profile && (isAdmin || profile.approved))

  if (!configured) return <AuthShell><h1>اتصال سامانه تنظیم نشده است</h1><p>مقادیر VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY را در تنظیمات محیطی میزبان وارد کنید.</p></AuthShell>

  if (mode === 'new-password' && session) return <AuthShell>
    <AuthHeader />
    <form className="auth-form" onSubmit={updatePassword}>
      <h1>تعیین رمز عبور جدید</h1>
      <label>رمز عبور جدید</label>
      <input type="password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="حداقل ۸ کاراکتر" />
      <button className="primary-btn" disabled={busy}>ذخیره رمز عبور</button>
    </form>
    <Messages error={error} notice={notice} />
  </AuthShell>

  if (!session || !profile || !canEnter) return <AuthShell>
    <AuthHeader />
    <div className="auth-tabs">
      <button className={mode === 'login' ? 'selected' : ''} onClick={() => {setMode('login');setError('');setNotice('')}}>ورود</button>
      <button className={mode === 'signup' ? 'selected' : ''} onClick={() => {setMode('signup');setError('');setNotice('')}}>ثبت‌نام کارکنان</button>
    </div>
    <form className="auth-form" onSubmit={submitAuth}>
      <h1>{mode === 'signup' ? 'ایجاد حساب کارمند' : mode === 'recovery' ? 'بازیابی رمز عبور' : 'ورود به سامانه'}</h1>
      {mode === 'signup' && <><label>نام و نام خانوادگی</label><input required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="نام کامل" /></>}
      <label>ایمیل</label>
      <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
      {mode !== 'recovery' && <><label>رمز عبور</label><input type="password" required minLength={6} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="رمز عبور" /></>}
      <button className="primary-btn" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : mode === 'signup' ? 'ثبت‌نام' : mode === 'recovery' ? 'ارسال راهنمای بازیابی' : 'ورود'}</button>
      {mode === 'login' && <button type="button" className="text-action" onClick={() => {setMode('recovery');setError('');setNotice('')}}>بازیابی رمز عبور</button>}
      {mode === 'recovery' && <button type="button" className="text-action" onClick={() => setMode('login')}>بازگشت به ورود</button>}
    </form>
    {session && profile && !canEnter && <div className="pending-banner"><Clock3/> حساب شما ثبت شده و تا تأیید مدیر امکان ورود به سامانه را ندارید.</div>}
    <Messages error={error} notice={notice} />
  </AuthShell>

  return <div className="dashboard">
    <header className="dashboard-header"><AuthHeader /><div className="user-chip"><span>{profile.full_name || profile.email}</span><button onClick={signOut}><LogOut size={16}/> خروج</button></div></header>
    <main className="dashboard-main">
      <div className="welcome-panel"><div><span className="eyebrow">جامعه دیجیتال کارکنان بیمارستان مدنی</span><h1>{isAdmin ? 'پنل مدیریت' : 'خوش آمدید'}</h1><p>{isAdmin ? 'مدیریت حساب‌ها و تأیید درخواست عضویت کارکنان' : 'حساب شما تأیید شده و دسترسی سامانه فعال است.'}</p></div><ShieldCheck size={38}/></div>
      {isAdmin ? <section className="admin-panel">
        <div className="section-title"><div><h2>کارکنان در انتظار تأیید</h2><p>پس از تأیید، کارمند می‌تواند وارد سامانه شود.</p></div><button className="refresh-btn" onClick={() => void loadPending()}><RefreshCw size={16}/> بروزرسانی</button></div>
        {pending.length === 0 ? <div className="empty-state"><CheckCircle2/><strong>در حال حاضر حسابی در انتظار تأیید نیست.</strong></div> : pending.map(item => <div className="staff-row" key={item.id}><div className="staff-icon"><Users/></div><div className="staff-details"><strong>{item.full_name || 'کارمند'}</strong><span>{item.email}</span></div><button className="primary-btn approve-btn" disabled={busy} onClick={() => void approve(item.id)}>تأیید حساب</button></div>)}
      </section> : <section className="admin-panel"><h2>حساب کاربری فعال است</h2><p>به سامانه شهروند مدنی خوش آمدید.</p></section>}
      <Messages error={error} notice={notice} />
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
