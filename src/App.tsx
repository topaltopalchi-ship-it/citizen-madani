import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { supabase } from './lib/supabase'
import {
  Activity, ArrowLeftRight, Bell, Building2, CalendarDays, CheckCircle2,
  ChevronLeft, ClipboardList, Clock3, Home, LogOut, Menu, RefreshCw,
  Search, ShieldCheck, UserRound, Users,
} from 'lucide-react'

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
type Page = 'خانه' | 'همکاران' | 'درخواست تبادل' | 'درخواست‌های من' | 'اطلاعیه‌ها' | 'پروفایل' | 'مدیریت'
type ExchangeRequest = {
  id: string
  employee_id: string
  request_type: string
  from_unit: string
  to_unit: string
  note: string | null
  status: string
  created_at: string
  reviewed_at: string | null
}
type Announcement = { id: string; title: string; body: string; priority: string; published_at: string | null; created_at: string }
type PortalSettings = { app_name: string; app_tagline: string; welcome_title: string; welcome_message: string }

const navItems: { label: Page; icon: typeof Home }[] = [
  { label: 'خانه', icon: Home },
  { label: 'همکاران', icon: Users },
  { label: 'درخواست تبادل', icon: ArrowLeftRight },
  { label: 'درخواست‌های من', icon: ClipboardList },
  { label: 'اطلاعیه‌ها', icon: Bell },
  { label: 'پروفایل', icon: UserRound },
]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [pending, setPending] = useState<PendingEmployee[]>([])
  const [colleagues, setColleagues] = useState<Profile[]>([])
  const [requests, setRequests] = useState<ExchangeRequest[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [settings, setSettings] = useState<PortalSettings | null>(null)
  const [page, setPage] = useState<Page>('خانه')
  const [mobileNav, setMobileNav] = useState(false)
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [department, setDepartment] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'تبادل بخش' | 'تبادل بیمارستان'>('تبادل بخش')
  const [fromUnit, setFromUnit] = useState('')
  const [toUnit, setToUnit] = useState('')
  const [note, setNote] = useState('')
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

  const loadPortalData = useCallback(async () => {
    if (!supabase || !session?.user || !profile?.is_active) return
    const [peopleResult, requestResult, announcementResult, settingsResult] = await Promise.all([
      supabase.from('employee_profiles')
        .select('id,display_name,role,is_active,first_name,last_name,department,job_title,avatar_path,created_at')
        .eq('is_active', true)
        .order('display_name', { ascending: true }),
      profile.role === 'admin'
        ? supabase.from('exchange_requests').select('id,employee_id,request_type,from_unit,to_unit,note,status,created_at,reviewed_at').order('created_at', { ascending: false })
        : supabase.from('exchange_requests').select('id,employee_id,request_type,from_unit,to_unit,note,status,created_at,reviewed_at').eq('employee_id', session.user.id).order('created_at', { ascending: false }),
      supabase.from('announcements').select('id,title,body,priority,published_at,created_at').eq('is_published', true).order('published_at', { ascending: false }),
      supabase.from('portal_settings').select('app_name,app_tagline,welcome_title,welcome_message').eq('singleton', true).maybeSingle(),
    ])
    if (peopleResult.error) setError('دریافت فهرست همکاران انجام نشد.')
    else setColleagues((peopleResult.data || []) as Profile[])
    if (requestResult.error) setError('دریافت درخواست‌ها انجام نشد.')
    else setRequests((requestResult.data || []) as ExchangeRequest[])
    if (announcementResult.error) setError('دریافت اطلاعیه‌ها انجام نشد.')
    else setAnnouncements((announcementResult.data || []) as Announcement[])
    if (!settingsResult.error && settingsResult.data) setSettings(settingsResult.data as PortalSettings)
  }, [profile, session])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    const client = supabase
    let disposed = false
    const hydrate = async (current: Session | null) => {
      if (disposed) return
      setSession(current)
      if (current?.user) await loadProfile(current.user)
      else { setProfile(null); setPending([]); setColleagues([]); setRequests([]); setAnnouncements([]) }
      if (!disposed) setLoading(false)
    }
    const handleAuthUrl = async (rawUrl: string) => {
      try {
        const callbackUrl = new URL(rawUrl)
        const fragment = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''))
        const queryParams = callbackUrl.searchParams
        const errorCode = fragment.get('error_code') || queryParams.get('error_code')
        const errorDescription = fragment.get('error_description') || queryParams.get('error_description')
        if (errorCode || errorDescription) {
          setError(errorDescription || 'لینک بازیابی معتبر نیست یا منقضی شده است. دوباره درخواست بازیابی کنید.')
          setMode('login')
          return
        }
        const accessToken = fragment.get('access_token') || queryParams.get('access_token')
        const refreshToken = fragment.get('refresh_token') || queryParams.get('refresh_token')
        const recovery = fragment.get('type') === 'recovery' || queryParams.get('type') === 'recovery'
        if (recovery) setMode('new-password')
        if (accessToken && refreshToken) {
          const { data, error: sessionError } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (sessionError) throw sessionError
          await hydrate(data.session)
        } else if (recovery) {
          setError('اطلاعات نشست بازیابی در لینک پیدا نشد. لینک تازه‌ای درخواست کنید.')
        }
      } catch (callbackError) {
        setError(callbackError instanceof Error ? callbackError.message : 'بازکردن لینک بازیابی انجام نشد.')
        setMode('login')
      }
    }
    void client.auth.getSession().then(({ data }) => hydrate(data.session))
    const { data: listener } = client.auth.onAuthStateChange((event, current) => {
      if (event === 'PASSWORD_RECOVERY') setMode('new-password')
      window.setTimeout(() => { void hydrate(current) }, 0)
    })
    if (!Capacitor.isNativePlatform()) {
      const initialParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      if (initialParams.get('type') === 'recovery') setMode('new-password')
    }
    let appUrlListener: ReturnType<typeof CapacitorApp.addListener> | undefined
    if (Capacitor.getPlatform() === 'android') {
      appUrlListener = CapacitorApp.addListener('appUrlOpen', ({ url }) => { void handleAuthUrl(url) })
      void CapacitorApp.getLaunchUrl().then(launch => {
        if (launch?.url) return handleAuthUrl(launch.url)
      }).catch(() => {
        if (!disposed) setError('بررسی لینک ورودی برنامه انجام نشد.')
      })
    }
    return () => {
      disposed = true
      listener.subscription.unsubscribe()
      if (appUrlListener) void appUrlListener.then(handle => handle.remove())
    }
  }, [loadProfile])

  useEffect(() => {
    if (profile?.role === 'admin') void loadPending()
    if (profile?.is_active) void loadPortalData()
  }, [profile, loadPending, loadPortalData])

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('اتصال Supabase تنظیم نشده است.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        if (email.trim().toLowerCase() === 'tabrizlialtay@gmail.com') {
          setError('این ایمیل متعلق به حساب مدیر موجود است. برای ورود مدیر از بخش ورود استفاده کنید.')
          return
        }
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
        const redirectTo = Capacitor.getPlatform() === 'android' ? 'com.citizenmadani.app://auth/callback' : window.location.origin
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo })
        if (authError) throw authError
        setNotice('اگر حسابی با این ایمیل وجود داشته باشد، راهنمای بازیابی رمز عبور ارسال خواهد شد.')
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
        if (authError) throw authError
        setSession(data.session)
        await loadProfile(data.user)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message.toLowerCase().includes('invalid login credentials')) setError('ایمیل یا رمز عبور صحیح نیست. حروف کوچک و بزرگ و زبان صفحه‌کلید را بررسی کنید.')
      else if (message.toLowerCase().includes('rate limit') || message.includes('429')) setError('تعداد درخواست‌ها زیاد شده است. کمی صبر کنید و سپس دوباره تلاش کنید.')
      else if (message.toLowerCase().includes('expired') || message.toLowerCase().includes('token')) setError('لینک بازیابی منقضی شده یا قبلاً استفاده شده است. لینک تازه‌ای درخواست کنید.')
      else setError(message || 'عملیات انجام نشد. دوباره تلاش کنید.')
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
    const { error: approveError } = await supabase.from('employee_profiles').update({ is_active: true }).eq('id', id).eq('role', 'employee')
    if (approveError) setError('فعال‌سازی حساب انجام نشد. مجوزهای مدیر را بررسی کنید.')
    else { setNotice('حساب کارمند با موفقیت تأیید شد.'); await loadPending() }
    setBusy(false)
  }

  const reviewRequest = async (id: string, status: 'approved' | 'rejected') => {
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    const { error: reviewError } = await supabase.from('exchange_requests')
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq('id', id)
    if (reviewError) setError('به‌روزرسانی وضعیت درخواست انجام نشد.')
    else { setNotice('وضعیت درخواست به‌روزرسانی شد.'); await loadPortalData() }
    setBusy(false)
  }

  const submitExchange = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !session?.user) return
    if (!fromUnit.trim() || !toUnit.trim()) { setError('مبدأ و مقصد را وارد کنید.'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('exchange_requests').insert({
      employee_id: session.user.id,
      request_type: kind,
      from_unit: fromUnit.trim(),
      to_unit: toUnit.trim(),
      note: note.trim() || null,
      status: 'pending',
    })
    if (insertError) setError('ثبت درخواست انجام نشد. لطفاً اطلاعات را بررسی کنید.')
    else {
      setNotice('درخواست شما با موفقیت ثبت شد.')
      setFromUnit(''); setToUnit(''); setNote(''); setPage('درخواست‌های من')
      await loadPortalData()
    }
    setBusy(false)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setPending([]); setColleagues([]); setRequests([]); setAnnouncements([]); setMode('login'); setPage('خانه')
  }

  const filteredColleagues = useMemo(() => colleagues.filter(person =>
    [person.display_name, person.department || '', person.job_title || ''].join(' ').toLowerCase().includes(query.toLowerCase())
  ), [colleagues, query])

  if (!supabase) return <AuthShell><AuthHeader/><h1>اتصال سامانه تنظیم نشده است</h1><p>متغیرهای VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY را در تنظیمات میزبان وارد کنید.</p></AuthShell>
  if (loading) return <AuthShell><AuthHeader/><p>در حال بررسی وضعیت حساب…</p></AuthShell>

  if (mode === 'new-password' && session) return <AuthShell>
    <AuthHeader/>
    <form className="auth-form" onSubmit={updatePassword}>
      <h1>تعیین رمز عبور جدید</h1><label>رمز عبور جدید</label>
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
      <label>ایمیل</label><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com"/>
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
      <AuthHeader/><div className="pending-banner"><Clock3/> ثبت‌نام شما کامل شده و حساب تا تأیید مدیر غیرفعال است.</div>
      <p>پس از تأیید مدیر، با همین ایمیل و رمز عبور وارد سامانه شوید.</p>
      <button className="text-action" onClick={signOut}>خروج از حساب</button><Messages error={error} notice={notice}/>
    </AuthShell>
  }

  const isAdmin = profile.role === 'admin'
  const appName = settings?.app_name || 'شهروند مدنی'
  const appTagline = settings?.app_tagline || 'جامعه دیجیتال کارکنان بیمارستان مدنی'
  const pageTitle = page === 'خانه' ? (settings?.welcome_title || 'یک جامعه؛ هزاران فرصت همکاری') : page
  const activeRequests = requests.filter(item => item.status === 'pending').length
  const visibleNav = isAdmin ? [...navItems, { label: 'مدیریت' as Page, icon: ShieldCheck }] : navItems

  return <div className="app-shell">
    <header className="topbar">
      <button className="mobile-menu icon-btn" onClick={() => setMobileNav(!mobileNav)} aria-label="منو"><Menu/></button>
      <div className="brand-mark"><Building2 size={23}/></div>
      <div className="brand"><strong>{appName}</strong><span>{appTagline}</span></div>
      <div className="top-actions">
        <button className="icon-btn notification" aria-label="اعلان‌ها" onClick={() => setPage('اطلاعیه‌ها')}><Bell size={19}/>{announcements.length > 0 && <i/>}</button>
        <span className="user-chip">{profile.display_name || session.user.email}</span>
        <button className="login-btn" onClick={signOut}><LogOut size={17}/> خروج</button>
      </div>
    </header>
    <div className="layout">
      <aside className={mobileNav ? 'sidebar open' : 'sidebar'}>
        <div className="side-caption">فضای کاری</div>
        {visibleNav.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'nav-item active' : 'nav-item'} onClick={() => {setPage(label);setMobileNav(false)}}><Icon size={18}/><span>{label}</span>{page === label && <ChevronLeft size={16} className="nav-arrow"/>}</button>)}
        <div className="side-card"><div className="side-card-icon"><ShieldCheck size={20}/></div><strong>همراه یکدیگر</strong><p>برای ساخت محیط کاری بهتر، ارتباط و همکاری را آسان‌تر کنیم.</p></div>
        <div className="side-footer"><ShieldCheck size={15}/> فضای اختصاصی کارکنان</div>
      </aside>
      <main className="main-content">
        <div className="welcome-row">
          <div><div className="eyebrow">بیمارستان مدنی · سامانه کارکنان</div><h1>{pageTitle}</h1><p>{page === 'خانه' ? (settings?.welcome_message || 'ارتباط، همکاری و همراهی همکاران در یک فضای مشترک.') : 'ابزارهای ارتباط و همکاری کارکنان بیمارستان مدنی.'}</p></div>
          <div className="date-chip"><CalendarDays size={17}/> حساب {isAdmin ? 'مدیر' : 'کارمند فعال'}</div>
        </div>

        {page === 'خانه' && <>
          <section className="hero-card"><div className="hero-content"><span className="hero-tag">کنار هم، قوی‌تر</span><h2>{settings?.welcome_title || 'یک جامعه؛ هزاران فرصت همکاری'}</h2><p>{settings?.welcome_message || 'با همکاران خود ارتباط بگیرید، درخواست‌های همکاری ثبت کنید و از تازه‌ترین اطلاعیه‌ها باخبر شوید.'}</p><button onClick={() => setPage('همکاران')} className="hero-btn">مشاهده همکاران <ChevronLeft size={17}/></button></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-building"><Building2 size={74}/><span>مدنی</span></div></div></section>
          <section className="stats-grid">
            <Stat icon={Users} value={String(colleagues.length)} label="کارکنان فعال" hint="دریافت‌شده از سامانه"/>
            <Stat icon={ArrowLeftRight} value={String(requests.length)} label={isAdmin ? 'درخواست‌های ثبت‌شده' : 'درخواست‌های من'} hint={isAdmin ? 'همه درخواست‌ها' : 'درخواست‌های حساب شما'}/>
            <Stat icon={Activity} value={String(activeRequests)} label="در انتظار بررسی" hint="وضعیت جاری درخواست‌ها"/>
          </section>
          <div className="section-heading"><div><h2>دسترسی سریع</h2><p>از بخش موردنظر خود شروع کنید.</p></div></div>
          <section className="quick-grid">
            <Quick icon={Users} title="فهرست همکاران" text="جست‌وجو و مشاهده همکاران فعال" onClick={() => setPage('همکاران')}/>
            <Quick icon={ArrowLeftRight} title="تبادل بخش یا بیمارستان" text="ثبت درخواست جابه‌جایی سازمانی" onClick={() => setPage('درخواست تبادل')}/>
            <Quick icon={ClipboardList} title="پیگیری درخواست‌ها" text="مشاهده وضعیت درخواست‌های شما" onClick={() => setPage('درخواست‌های من')}/>
          </section>
          <section className="notice"><div className="notice-icon"><Bell size={20}/></div><div><strong>آخرین اطلاعیه</strong><p>{announcements[0]?.title || 'در حال حاضر اطلاعیه جدیدی منتشر نشده است.'}</p></div></section>
        </>}

        {page === 'همکاران' && <section className="panel">
          <div className="panel-title"><div><h2>فهرست همکاران</h2><p>فقط پروفایل کارکنان فعال نمایش داده می‌شود.</p></div><span className="count-pill">{filteredColleagues.length} نفر</span></div>
          <div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="جست‌وجوی نام، سمت یا بخش..."/></div>
          <div className="people-list">{filteredColleagues.map(person => <div className="person-row" key={person.id}><div className="avatar">{(person.display_name || 'ک').slice(0,1)}</div><div className="person-info"><strong>{person.display_name}</strong><span>{person.job_title || 'کارمند'} · {person.department || 'بخش ثبت نشده'}</span></div><span className="online-dot">فعال</span></div>)}</div>
          {filteredColleagues.length === 0 && <div className="empty-state"><Users size={32}/><strong>همکاری پیدا نشد</strong><span>عبارت دیگری را جست‌وجو کنید.</span></div>}
        </section>}

        {page === 'درخواست تبادل' && <section className="panel form-panel">
          <div className="panel-title"><div><h2>درخواست تبادل بخش یا بیمارستان</h2><p>درخواست برای بررسی مدیر ثبت می‌شود.</p></div><div className="form-icon"><ArrowLeftRight/></div></div>
          <form onSubmit={submitExchange}>
            <label>نوع درخواست</label><div className="choice-row">
              <button type="button" className={kind === 'تبادل بخش' ? 'choice selected' : 'choice'} onClick={() => setKind('تبادل بخش')}>تبادل بخش</button>
              <button type="button" className={kind === 'تبادل بیمارستان' ? 'choice selected' : 'choice'} onClick={() => setKind('تبادل بیمارستان')}>تبادل بیمارستان</button>
            </div>
            <div className="field-grid">
              <div><label htmlFor="fromUnit">{kind === 'تبادل بخش' ? 'بخش فعلی' : 'بیمارستان فعلی'}</label><input id="fromUnit" required value={fromUnit} onChange={e => setFromUnit(e.target.value)} placeholder="محل فعلی خدمت"/></div>
              <div><label htmlFor="toUnit">{kind === 'تبادل بخش' ? 'بخش موردنظر' : 'بیمارستان مقصد'}</label><input id="toUnit" required value={toUnit} onChange={e => setToUnit(e.target.value)} placeholder="محل موردنظر"/></div>
            </div>
            <label htmlFor="note">توضیحات و دلیل درخواست</label><textarea id="note" value={note} onChange={e => setNote(e.target.value)} placeholder="در صورت نیاز توضیحات تکمیلی را بنویسید..." rows={4}/>
            <div className="form-actions"><span>درخواست پس از ثبت در پنل مدیریت بررسی می‌شود.</span><button className="primary-btn" type="submit" disabled={busy}>{busy ? 'در حال ثبت…' : 'ثبت درخواست'} <ChevronLeft size={17}/></button></div>
          </form>
        </section>}

        {page === 'درخواست‌های من' && <section className="panel">
          <div className="panel-title"><div><h2>{isAdmin ? 'همه درخواست‌های تبادل' : 'درخواست‌های من'}</h2><p>پیگیری وضعیت درخواست‌های ثبت‌شده</p></div>{!isAdmin && <button className="primary-btn" onClick={() => setPage('درخواست تبادل')}>درخواست جدید</button>}</div>
          {requests.length === 0 ? <div className="empty-state"><ClipboardList size={36}/><strong>هنوز درخواستی ثبت نشده است</strong><span>درخواست تبادل بخش یا بیمارستان را ثبت کنید.</span>{!isAdmin && <button className="primary-btn" onClick={() => setPage('درخواست تبادل')}>ثبت درخواست</button>}</div> :
          <div className="request-list">{requests.map(item => <div className="request-row" key={item.id}><div className="request-symbol"><ArrowLeftRight/></div><div className="request-info"><strong>{item.request_type}</strong><span>{item.from_unit} ← {item.to_unit}</span>{item.note && <small>{item.note}</small>}{isAdmin && <small>شناسه کارمند: {item.employee_id.slice(0,8)}</small>}</div><span className={item.status === 'pending' ? 'status-pending' : 'count-pill'}>{statusLabel(item.status)}</span>{isAdmin && item.status === 'pending' && <div className="review-actions"><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'approved')}>تأیید</button><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'rejected')}>رد</button></div>}</div>)}</div>}
        </section>}

        {page === 'اطلاعیه‌ها' && <section className="panel">
          <div className="panel-title"><div><h2>اطلاعیه‌های بیمارستان</h2><p>اطلاعیه‌های منتشرشده برای کارکنان</p></div><span className="count-pill">{announcements.length} مورد</span></div>
          {announcements.length === 0 ? <div className="empty-state"><Bell size={32}/><strong>اطلاعیه‌ای منتشر نشده است</strong></div> : announcements.map(item => <article className="announcement-row" key={item.id}><div className="notice-icon"><Bell size={19}/></div><div><strong>{item.title}</strong><p>{item.body}</p><small>{item.priority === 'important' ? 'مهم' : 'اطلاعیه'} · {item.published_at ? new Date(item.published_at).toLocaleDateString('fa-IR') : ''}</small></div></article>)}
        </section>}

        {page === 'پروفایل' && <section className="panel profile-panel">
          <div className="profile-avatar"><UserRound size={34}/></div><h2>{profile.display_name || 'کارمند'}</h2>
          <p>{session.user.email}</p><p>{profile.job_title || 'عنوان شغلی ثبت نشده'} · {profile.department || 'بخش ثبت نشده'}</p>
          <span className="count-pill">{isAdmin ? 'مدیر سامانه' : 'کارمند فعال'}</span>
        </section>}

        {page === 'مدیریت' && isAdmin && <section className="panel">
          <div className="panel-title"><div><h2>مدیریت کارکنان</h2><p>تأیید عضویت و فعال‌سازی حساب کارکنان</p></div><button className="refresh-btn" onClick={() => {void loadPending();void loadPortalData()}}><RefreshCw size={16}/> بروزرسانی</button></div>
          {pending.length === 0 ? <div className="empty-state"><CheckCircle2/><strong>در حال حاضر حسابی در انتظار تأیید نیست.</strong></div> : pending.map(item => {
            const ready = Boolean(item.first_name && item.last_name && item.department && item.job_title && item.avatar_path)
            return <div className="staff-row" key={item.id}><div className="staff-icon"><Users/></div><div className="staff-details"><strong>{[item.first_name,item.last_name].filter(Boolean).join(' ') || item.display_name || 'کارمند جدید'}</strong><span>{[item.department,item.job_title].filter(Boolean).join(' · ') || 'اطلاعات پرسنلی تکمیل نشده'}</span></div><button className="primary-btn approve-btn" disabled={busy || !ready} onClick={() => void approve(item.id)}>{ready ? 'تأیید و فعال‌سازی' : 'در انتظار تکمیل اطلاعات'}</button></div>
          })}
          <div className="section-heading admin-requests-heading"><h2>درخواست‌های تبادل در انتظار بررسی</h2></div>
          {requests.filter(item => item.status === 'pending').length === 0 ? <p className="demo-note">درخواست در انتظار بررسی وجود ندارد.</p> : requests.filter(item => item.status === 'pending').map(item => <div className="request-row" key={item.id}><div className="request-info"><strong>{item.request_type}</strong><span>{item.from_unit} ← {item.to_unit}</span></div><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'approved')}>تأیید</button><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'rejected')}>رد</button></div>)}
        </section>}

        <Messages error={error} notice={notice}/>
        <footer className="footer">{appName} <span>·</span> فضای اختصاصی کارکنان بیمارستان مدنی</footer>
      </main>
    </div>
  </div>
}

function statusLabel(status: string) {
  if (status === 'approved') return 'تأییدشده'
  if (status === 'rejected') return 'ردشده'
  if (status === 'cancelled') return 'لغوشده'
  return 'در انتظار بررسی'
}
function Stat({ icon: Icon, value, label, hint }: any) {
  return <div className="stat-card"><div className="stat-icon"><Icon size={20}/></div><div><strong>{value}</strong><span>{label}</span><small>{hint}</small></div></div>
}
function Quick({ icon: Icon, title, text, onClick }: any) {
  return <button className="quick-card" onClick={onClick}><div className="quick-icon"><Icon size={22}/></div><div><strong>{title}</strong><span>{text}</span></div><ChevronLeft size={18} className="quick-arrow"/></button>
}
function AuthHeader() {
  return <div className="auth-brand"><div className="brand-mark"><ShieldCheck/></div><div><strong>شهروند مدنی</strong><span>سامانه جامعه دیجیتال کارکنان بیمارستان مدنی</span></div></div>
}
function AuthShell({ children }: { children: ReactNode }) {
  return <main className="auth-page"><section className="auth-card">{children}</section><p className="auth-foot">شهروند مدنی · دسترسی امن کارکنان</p></main>
}
function Messages({ error, notice }: { error: string; notice: string }) {
  return <>{error && <div className="message error-message">{error}</div>}{notice && <div className="message success-message">{notice}</div>}</>
}
