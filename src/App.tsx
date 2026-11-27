import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import RoleAccessManager from './RoleAccessManager'
import VendorApp from './VendorApp'
import WelfareContracts from './WelfareContracts'
import Advertisements from './Advertisements'
import ClinicalLearningReports from './ClinicalLearningReports'
import EmpathyCenter from './EmpathyCenter'
import EmployeeComplaintReplies from './EmployeeComplaintReplies'
import WelfareContentManager from './WelfareContentManager'
import { supabase, setRememberSession, clearRememberedSession, getRememberedEmail, getRememberSession, setRememberedEmail } from './lib/supabase'
import {
  Activity, ArrowLeftRight, Bell, Building2, CalendarDays, CheckCircle2, Bug,
  ChevronLeft, ClipboardList, Clock3, Home, LogOut, RefreshCw,
  Search, ShieldCheck, UserRound, Users, Newspaper, Store, Wallet, MessageCircle,
  Megaphone, Coffee, Contact, ShoppingCart, Mic, Keyboard, ShoppingBag, Phone, MapPin,
  Refrigerator, MoreHorizontal, Star, Heart, Share2, Package, ImagePlus, Trash2, FileText, CalendarClock, BookOpen, Download, Stethoscope, Video, FileVideo,
} from 'lucide-react'

type Profile = {
  id: string
  display_name: string
  role: 'employee' | 'admin' | 'hospital_management' | 'hospital_president' | 'welfare_manager' | 'vendor'
  is_active: boolean
  first_name: string | null
  last_name: string | null
  department: string | null
  job_title: string | null
  avatar_path: string | null
  avatar_url?: string | null
  created_at: string
}
type PendingEmployee = Pick<Profile, 'id' | 'display_name' | 'first_name' | 'last_name' | 'department' | 'job_title' | 'avatar_path' | 'created_at'>
type AuthMode = 'login' | 'signup' | 'recovery' | 'new-password'
type Page = 'خانه' | 'همکاران' | 'درخواست تبادل' | 'درخواست‌های من' | 'اطلاعیه‌ها' | 'پروفایل' | 'مدیریت' | 'اخبار بیمارستان' | 'بازارچه' | 'حقوق و کارانه' | 'درد دل' | 'تبلیغات' | 'امور رفاهی' | 'روابط عمومی' | 'خرید و فروش' | 'ثبت خطا و تجربه' | 'همدلی' | 'آموزش' | 'آپدیت و بروزرسانی' | 'پنل‌های اختصاصی'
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
type Announcement = { id: string; title: string; body: string; category: string; priority: string; published_at: string | null; created_at: string }
type PortalSettings = { app_name: string; app_tagline: string; welcome_title: string; welcome_message: string }
type MarketVendor = { user_id:string; shop_name:string; description:string|null; contact_phone:string|null; workplace:string|null; cover_image_path:string|null; booth_number:number|null; category:string|null }
type MarketProduct = { id:string; vendor_id:string; title:string; description:string|null; price:number|null; image_path:string|null; is_available:boolean; installment_enabled:boolean; installment_count:number; installment_down_payment_percent:number; installment_interval_days:number; created_at:string }
type MarketInstallmentPayment = { id:string; receipt_path:string; status:string; vendor_note:string; created_at:string }; type MarketInstallment = { id:string; installment_number:number; amount:number; due_date:string; status:string; marketplace_installment_payments?:MarketInstallmentPayment[] }; type MarketOrder = { id:string; buyer_id:string; vendor_id:string; product_id:string|null; product_title:string; quantity:number; unit_price:number|null; total_price:number|null; buyer_name:string; buyer_phone:string; delivery_method:string; delivery_note:string; status:string; payment_mode:'cash'|'installment'; installment_count:number; marketplace_installments?:MarketInstallment[]; created_at:string }
const toDialablePhone = (value:string) => value.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9+]/g,'')
const marketQuantityNumber = (value:string) => { const normalized=value.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))); const match=normalized.match(/\d+/); return match?Number(match[0]):0 }
type ClassifiedAd = { id:string; employee_id:string; seller_name:string; title:string; category:string; description:string; price:number|null; contact_phone:string|null; created_at:string }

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
  const [specialPanelsOpen, setSpecialPanelsOpen] = useState(false)
  const [specialPanelAudience, setSpecialPanelAudience] = useState<'vendor'|'welfare_manager'|'hospital_president'>('vendor')
  const [updateInfo, setUpdateInfo] = useState<{versionName:string;versionCode:number;apkUrl:string;releaseNotes?:string;publishedAt?:string}|null>(null)
  const [learningAudience, setLearningAudience] = useState<'پزشکان'|'غیرپزشکان'|null>(null)
  const [updateCheckState, setUpdateCheckState] = useState<'idle'|'checking'|'available'|'unavailable'>('idle')
  const [updateCheckError, setUpdateCheckError] = useState('')
  const [complaintMode, setComplaintMode] = useState<'audio' | 'text' | null>(null)
  const [complaintText, setComplaintText] = useState('')
  const [complaintSending, setComplaintSending] = useState(false)
  const [complaintSent, setComplaintSent] = useState(false)
  const [complaintRecording, setComplaintRecording] = useState(false)
  const [complaintAudioUrl, setComplaintAudioUrl] = useState('')
  const [complaintError, setComplaintError] = useState('')
  const complaintRecorderRef = useRef<MediaRecorder | null>(null)
  const complaintStreamRef = useRef<MediaStream | null>(null)
  const complaintChunksRef = useRef<Blob[]>([])
  const complaintAudioBlobRef = useRef<Blob | null>(null)
  const [marketCategory, setMarketCategory] = useState<string | null>(null)
  const [marketVendors, setMarketVendors] = useState<MarketVendor[]>([])
  const [marketProducts, setMarketProducts] = useState<MarketProduct[]>([])
  const [selectedMarketBooth, setSelectedMarketBooth] = useState<string | null>(null)
  const [selectedMarketProduct, setSelectedMarketProduct] = useState<MarketProduct | null>(null)
  const [marketOrderQuantity, setMarketOrderQuantity] = useState('1')
  const [marketPaymentMode, setMarketPaymentMode] = useState<'cash'|'installment'>('cash')
  const [marketVendorCards, setMarketVendorCards] = useState<Record<string,{bank_card_number:string;bank_card_holder:string}>>({})
  const [marketBuyerPhone, setMarketBuyerPhone] = useState('')
  const [marketDeliveryMethod, setMarketDeliveryMethod] = useState('تحویل حضوری در بیمارستان مدنی')
  const [marketDeliveryNote, setMarketDeliveryNote] = useState('')
  const [marketOrderBusy, setMarketOrderBusy] = useState(false)
  const [marketOrderError, setMarketOrderError] = useState('')
  const [marketOrderMessage, setMarketOrderMessage] = useState('')
  const [myMarketOrders, setMyMarketOrders] = useState<MarketOrder[]>([])
  const [showMyMarketOrders, setShowMyMarketOrders] = useState(false)
  useEffect(() => { setSelectedMarketProduct(null); setMarketOrderQuantity('1'); setMarketBuyerPhone(''); setMarketDeliveryMethod('تحویل حضوری در بیمارستان مدنی'); setMarketDeliveryNote(''); setMarketOrderError(''); setMarketOrderMessage(''); setMarketOrderBusy(false) }, [selectedMarketBooth, marketCategory])
  const [welfareCategory, setWelfareCategory] = useState<string | null>(null)
  const [publicRelationsCategory, setPublicRelationsCategory] = useState('همه اطلاعیه‌ها')
  const [classifiedCategory, setClassifiedCategory] = useState<string | null>(null)
  const [classifiedAds, setClassifiedAds] = useState<ClassifiedAd[]>([])
  const [classifiedTitle, setClassifiedTitle] = useState('')
  const [classifiedDescription, setClassifiedDescription] = useState('')
  const [classifiedPrice, setClassifiedPrice] = useState('')
  const [classifiedPhone, setClassifiedPhone] = useState('')
  const [classifiedFormCategory, setClassifiedFormCategory] = useState('سایر آگهی‌ها')
  const [classifiedSending, setClassifiedSending] = useState(false)
  const [classifiedMessage, setClassifiedMessage] = useState('')
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState(() => getRememberedEmail())
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(() => getRememberSession())
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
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

  const placeMarketOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !session?.user || !profile?.is_active || !selectedMarketProduct) return
    const phone = marketBuyerPhone.trim()
    if (!/^[+0-9۰-۹٠-٩][0-9۰-۹٠-٩\\s()-]{7,19}$/.test(phone)) { setMarketOrderError('شماره تماس معتبر وارد کنید.'); return }
    const p = selectedMarketProduct
    const quantity = marketQuantityNumber(marketOrderQuantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) { setMarketOrderError('مقدار معتبر بین ۱ تا ۹۹۹ وارد کنید.'); return }
    const total = p.price===null ? null : Math.round(Number(p.price)*quantity*100)/100
    if (marketPaymentMode==='installment' && (!p.installment_enabled || total===null || !Number.isFinite(total))) { setMarketOrderError('فروش اقساطی برای این محصول فعال نیست.'); return }
    setMarketOrderBusy(true); setMarketOrderError(''); setMarketOrderMessage('')
    try {
      const count=marketPaymentMode==='installment'?Math.max(2,Math.min(24,p.installment_count||3)):1
      const { data, error } = await supabase.from('marketplace_orders').insert({buyer_id:session.user.id,vendor_id:p.vendor_id,product_id:p.id,product_title:p.title,quantity,unit_price:p.price,total_price:total,buyer_name:profile.display_name || 'کارمند بیمارستان مدنی',buyer_phone:phone,delivery_method:marketDeliveryMethod,delivery_note:marketDeliveryNote.trim(),payment_mode:marketPaymentMode,installment_count:count,installment_down_payment_percent:marketPaymentMode==='installment'?p.installment_down_payment_percent:0,installment_interval_days:marketPaymentMode==='installment'?p.installment_interval_days:30}).select('id').single()
      if (error || !data) { setMarketOrderError('ثبت سفارش انجام نشد: '+(error?.message || 'خطای نامشخص')); return }
      if(marketPaymentMode==='installment' && total!==null){
        const percent=Math.max(0,Math.min(100,p.installment_down_payment_percent||0))
        const first=percent>0?Math.round(total*percent)/100:Math.round((total/count)*100)/100
        const restCount=percent>0?count-1:count
        const restAmount=percent>0?total-first:total
        const base=Math.round((restAmount/restCount)*100)/100
        const rows=Array.from({length:count},(_,i)=>{
          const amount=i===0?first:(i===count-1?Math.round((restAmount-base*(restCount-1))*100)/100:base)
          const due=new Date();due.setUTCDate(due.getUTCDate()+i*(p.installment_interval_days||30))
          return {order_id:data.id,installment_number:i+1,amount,due_date:due.toISOString().slice(0,10)}
        })
        const {error:installmentError}=await supabase.from('marketplace_installments').insert(rows)
        if(installmentError){setMarketOrderError('سفارش ثبت شد اما ساخت جدول اقساط کامل نشد؛ با پشتیبانی تماس بگیرید. '+installmentError.message);return}
      }
      setMarketOrderMessage(marketPaymentMode==='installment'?'سفارش اقساطی ثبت شد. برای پرداخت پیش‌پرداخت، وارد بخش سفارش‌های من شوید.':'سفارش شما ثبت شد. غرفه‌دار پس از بررسی با شما هماهنگ می‌کند.')
      setSelectedMarketProduct(null); setMarketOrderQuantity('1'); setMarketPaymentMode('cash'); setMarketDeliveryNote('')
      await loadMyMarketOrders()
    } catch {
      setMarketOrderError('ارتباط با سامانه سفارش برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید.')
    } finally { setMarketOrderBusy(false) }
  }

  const loadMyMarketOrders = async () => {
    if (!supabase || !session?.user) return
    const {data,error}=await supabase.from('marketplace_orders').select('*,marketplace_installments(*,marketplace_installment_payments(*))').eq('buyer_id',session.user.id).order('created_at',{ascending:false})
    if(error) setMarketOrderError('دریافت سفارش‌ها انجام نشد: '+error.message)
    else {
      const orders=(data||[]) as MarketOrder[]
      setMyMarketOrders(orders)
      const vendorIds=[...new Set(orders.filter(o=>o.payment_mode==='installment').map(o=>o.vendor_id))]
      if(vendorIds.length){const {data:cards}=await supabase.from('vendor_payment_settings').select('vendor_id,bank_card_number,bank_card_holder').in('vendor_id',vendorIds);const map:Record<string,{bank_card_number:string;bank_card_holder:string}>={};(cards||[]).forEach((x:any)=>{map[x.vendor_id]={bank_card_number:x.bank_card_number,bank_card_holder:x.bank_card_holder}});setMarketVendorCards(map)}
      setShowMyMarketOrders(true)
    }
  }

  const copyVendorCardNumber = async (value:string) => {
    try { await navigator.clipboard.writeText(value.replace(/\\s/g,'')); setMarketOrderMessage('شماره کارت کپی شد. پس از کارت‌به‌کارت، تصویر رسید را برای همین قسط ارسال کنید.') }
    catch { setMarketOrderError('کپی خودکار شماره کارت در این دستگاه در دسترس نیست؛ شماره کارت را دستی کپی کنید.') }
  }

  const submitInstallmentReceipt = async (installmentId:string,file:File) => {
    if(!supabase||!session?.user)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){setMarketOrderError('رسید باید تصویر JPG، PNG یا WEBP و حداکثر ۱۰ مگابایت باشد.');return}
    setMarketOrderBusy(true);setMarketOrderError('')
    const paymentId=crypto.randomUUID()
    const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'
    const path=paymentId+'/receipt.'+ext
    try{
      const {error:rowError}=await supabase.from('marketplace_installment_payments').insert({id:paymentId,installment_id:installmentId,buyer_id:session.user.id,receipt_path:path})
      if(rowError)throw rowError
      const {error:uploadError}=await supabase.storage.from('marketplace-payment-receipts').upload(path,file,{contentType:file.type,upsert:false})
      if(uploadError){await supabase.from('marketplace_installment_payments').delete().eq('id',paymentId);throw uploadError}
      setMarketOrderMessage('رسید با موفقیت ارسال شد و منتظر تأیید غرفه‌دار است.')
      await loadMyMarketOrders()
    }catch(e){setMarketOrderError('ارسال رسید انجام نشد: '+(e instanceof Error?e.message:'خطای ارتباطی'))}
    finally{setMarketOrderBusy(false)}
  }
  const submitClassifiedAd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !session?.user || !profile?.is_active) return
    if (!classifiedTitle.trim() || classifiedDescription.trim().length < 5) {
      setClassifiedMessage('عنوان و توضیحات آگهی را کامل وارد کنید.')
      return
    }
    setClassifiedSending(true)
    setClassifiedMessage('')
    const { data, error } = await supabase.from('employee_classified_ads').insert({
      employee_id: session.user.id,
      seller_name: profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'همکار مدنی',
      title: classifiedTitle.trim(),
      category: classifiedFormCategory,
      description: classifiedDescription.trim(),
      price: classifiedPrice.trim() ? Number(classifiedPrice.replace(/,/g, '')) : null,
      contact_phone: classifiedPhone.trim() || null,
      status: 'published',
    }).select('id,employee_id,seller_name,title,category,description,price,contact_phone,created_at').single()
    if (error) setClassifiedMessage('ثبت آگهی انجام نشد: ' + error.message)
    else {
      setClassifiedAds(old => [data as ClassifiedAd, ...old])
      setClassifiedTitle(''); setClassifiedDescription(''); setClassifiedPrice(''); setClassifiedPhone('')
      setClassifiedMessage('آگهی شما با موفقیت منتشر شد و برای همه همکاران قابل مشاهده است.')
    }
    setClassifiedSending(false)
  }

  const deleteClassifiedAd = async (id:string) => {
    if (!supabase || !session?.user) return
    if (!window.confirm('آگهی خودتان حذف شود؟')) return
    const { error } = await supabase.from('employee_classified_ads').delete().eq('id',id).eq('employee_id',session.user.id)
    if (error) setClassifiedMessage('حذف آگهی انجام نشد: ' + error.message)
    else { setClassifiedAds(old => old.filter(item => item.id !== id)); setClassifiedMessage('آگهی حذف شد.') }
  }

  const startComplaintRecording = async () => {
    setComplaintError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComplaintError('ضبط صدا در این نسخه پشتیبانی نمی‌شود. لطفاً از ثبت متنی استفاده کنید.')
      return
    }
    try {
      if (complaintAudioUrl) URL.revokeObjectURL(complaintAudioUrl)
      setComplaintAudioUrl('')
      complaintAudioBlobRef.current = null
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      complaintStreamRef.current = stream
      complaintChunksRef.current = []
      const preferredType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
      const recorder = preferredType ? new MediaRecorder(stream, { mimeType: preferredType }) : new MediaRecorder(stream)
      complaintRecorderRef.current = recorder
      recorder.ondataavailable = event => {
        if (event.data.size > 0) complaintChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(complaintChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (blob.size > 0) {
          complaintAudioBlobRef.current = blob
          setComplaintAudioUrl(URL.createObjectURL(blob))
        }
        stream.getTracks().forEach(track => track.stop())
        complaintStreamRef.current = null
        complaintRecorderRef.current = null
        setComplaintRecording(false)
      }
      recorder.onerror = () => {
        setComplaintError('هنگام ضبط صدا خطایی رخ داد. دوباره تلاش کنید.')
        stream.getTracks().forEach(track => track.stop())
        complaintStreamRef.current = null
        complaintRecorderRef.current = null
        setComplaintRecording(false)
      }
      recorder.start()
      setComplaintRecording(true)
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      setComplaintError(name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
        ? 'اجازه استفاده از میکروفن داده نشد. هنگام درخواست، گزینه اجازه را انتخاب کنید و دسترسی میکروفن برنامه را در تنظیمات گوشی بررسی کنید.'
        : 'میکروفن در دسترس نیست یا ضبط صدا توسط دستگاه پشتیبانی نمی‌شود. دوباره تلاش کنید.')
      complaintStreamRef.current?.getTracks().forEach(track => track.stop())
      complaintStreamRef.current = null
    }
  }

  const stopComplaintRecording = () => {
    if (complaintRecorderRef.current?.state === 'recording') complaintRecorderRef.current.stop()
  }

  const submitAudioComplaint = async () => {
    const audioBlob = complaintAudioBlobRef.current
    if (!supabase || !session?.user || !audioBlob || complaintSending) return
    if (audioBlob.size > 15 * 1024 * 1024) {
      setComplaintError('حجم فایل صوتی بیشتر از ۱۵ مگابایت است. لطفاً پیام کوتاه‌تری ضبط کنید.')
      return
    }
    setComplaintSending(true)
    setComplaintError('')
    let uploadedPath = ''
    try {
      const contentType = (audioBlob.type || 'audio/webm').split(';')[0].toLowerCase()
      const extension = contentType === 'audio/mp4' ? 'm4a'
        : contentType === 'audio/ogg' ? 'ogg'
        : contentType === 'audio/aac' ? 'aac'
        : contentType === 'audio/mpeg' ? 'mp3' : 'webm'
      uploadedPath = `${session.user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from('employee-complaint-audio')
        .upload(uploadedPath, audioBlob, { contentType, cacheControl: '3600', upsert: false })
      if (uploadError) throw uploadError
      const { error: insertError } = await supabase.from('employee_complaints').insert({
        employee_id: session.user.id,
        message: 'پیام صوتی',
        audio_path: uploadedPath,
      })
      if (insertError) throw insertError
      setComplaintSent(true)
      complaintAudioBlobRef.current = null
      if (complaintAudioUrl) URL.revokeObjectURL(complaintAudioUrl)
      setComplaintAudioUrl('')
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from('employee-complaint-audio').remove([uploadedPath]).catch(() => undefined)
      }
      setComplaintError(err instanceof Error ? err.message : 'ارسال پیام صوتی انجام نشد. لطفاً دوباره تلاش کنید.')
    } finally {
      setComplaintSending(false)
    }
  }

  const submitTextComplaint = async () => {
    const message = complaintText.trim()
    if (!supabase || !session?.user || !message || complaintSending) return
    setComplaintSending(true)
    setComplaintError('')
    try {
      const { error: submitError } = await supabase.from('employee_complaints').insert({ employee_id: session.user.id, message })
      if (submitError) throw submitError
      setComplaintText('')
      setComplaintSent(true)
    } catch (err) {
      setComplaintError(err instanceof Error ? err.message : 'ارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.')
    } finally {
      setComplaintSending(false)
    }
  }

  useEffect(() => () => {
    if (complaintRecorderRef.current?.state === 'recording') complaintRecorderRef.current.stop()
    else complaintStreamRef.current?.getTracks().forEach(track => track.stop())
    if (complaintAudioUrl) URL.revokeObjectURL(complaintAudioUrl)
  }, [complaintAudioUrl])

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
    const client = supabase
    const [peopleResult, requestResult, announcementResult, settingsResult, vendorsResult, productsResult, classifiedResult] = await Promise.all([
      client.from('employee_profiles')
        .select('id,display_name,role,is_active,first_name,last_name,department,job_title,avatar_path,created_at')
        .eq('role', 'employee')
        .eq('is_active', true)
        .order('display_name', { ascending: true }),
      profile.role === 'admin'
        ? client.from('exchange_requests').select('id,employee_id,request_type,from_unit,to_unit,note,status,created_at,reviewed_at').order('created_at', { ascending: false })
        : client.from('exchange_requests').select('id,employee_id,request_type,from_unit,to_unit,note,status,created_at,reviewed_at').eq('employee_id', session.user.id).order('created_at', { ascending: false }),
      client.from('announcements').select('id,title,body,category,priority,published_at,created_at').eq('is_published', true).order('published_at', { ascending: false }),
      client.from('portal_settings').select('app_name,app_tagline,welcome_title,welcome_message').eq('singleton', true).maybeSingle(),
      client.from('vendor_profiles').select('user_id,shop_name,description,contact_phone,workplace,cover_image_path,booth_number,category').order('booth_number', { ascending: true }),
      client.from('vendor_products').select('id,vendor_id,title,description,price,image_path,is_available,installment_enabled,installment_count,installment_down_payment_percent,installment_interval_days,created_at').order('created_at', { ascending: false }),
      client.from('employee_classified_ads').select('id,employee_id,seller_name,title,category,description,price,contact_phone,created_at').eq('status','published').order('created_at',{ascending:false}),
    ])
    if (peopleResult.error) setError('دریافت فهرست همکاران انجام نشد.')
    else {
      const people = (peopleResult.data || []) as Profile[]
      const peopleWithPhotos = await Promise.all(people.map(async person => {
        if (!person.avatar_path) return { ...person, avatar_url: null }
        const { data: photoData, error: photoError } = await client.storage
          .from('employee-profile-photos')
          .createSignedUrl(person.avatar_path, 60 * 60 * 24)
        return { ...person, avatar_url: photoError ? null : photoData?.signedUrl || null }
      }))
      setColleagues(peopleWithPhotos)
    }
    if (requestResult.error) setError('دریافت درخواست‌ها انجام نشد.')
    else setRequests((requestResult.data || []) as ExchangeRequest[])
    if (announcementResult.error) setError('دریافت اطلاعیه‌ها انجام نشد.')
    else setAnnouncements((announcementResult.data || []) as Announcement[])
    if (!settingsResult.error && settingsResult.data) setSettings(settingsResult.data as PortalSettings)
    if (vendorsResult.error) setError('دریافت غرفه‌های بازارچه انجام نشد: ' + vendorsResult.error.message)
    else setMarketVendors((vendorsResult.data || []) as MarketVendor[])
    if (productsResult.error) setError('دریافت محصولات بازارچه انجام نشد: ' + productsResult.error.message)
    else setMarketProducts((productsResult.data || []) as MarketProduct[])
    if (classifiedResult.error) setError('دریافت آگهی‌های خرید و فروش انجام نشد: ' + classifiedResult.error.message)
    else setClassifiedAds((classifiedResult.data || []) as ClassifiedAd[])
  }, [profile, session])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    const client = supabase
    const hydrate = async (current: Session | null) => {
      setSession(current)
      if (current?.user) await loadProfile(current.user)
      else { setProfile(null); setPending([]); setColleagues([]); setRequests([]); setAnnouncements([]) }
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
    if (profile?.is_active && (profile.role === 'employee' || profile.role === 'admin')) void loadPortalData()
  }, [profile, loadPending, loadPortalData])

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('اتصال Supabase تنظیم نشده است.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        const normalizedEmail = email.trim().toLowerCase()
        setRememberSession(true)
        const { data: registration, error: registrationError } = await supabase.functions.invoke('employee-signup-no-email', {
          body: { email: normalizedEmail, password },
        })
        if (registrationError) throw new Error('ارتباط با سرویس ثبت‌نام برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.')
        if (registration?.error) throw new Error(registration.error)
        const { data, error: loginError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
        if (loginError || !data.user || !data.session) {
          throw new Error('حساب ساخته شد، اما ورود خودکار انجام نشد. به صفحه ورود بروید و با همین ایمیل و رمز وارد شوید.')
        }
        const { data: createdProfile, error: createdProfileError } = await supabase.from('employee_profiles').select('role').eq('id', data.user.id).maybeSingle()
        if (createdProfileError) throw createdProfileError
        if (createdProfile?.role === 'vendor' || createdProfile?.role === 'welfare_manager' || createdProfile?.role === 'hospital_president') {
          await supabase.auth.signOut()
          setSession(null)
          setError('این ایمیل برای یک پنل اختصاصی ثبت شده است. لطفاً از پنل مربوط به همان نقش وارد شوید.')
          return
        }
        setSession(data.session)
        setRememberedEmail(normalizedEmail)
        await loadProfile(data.user)
        setNotice('حساب شما ساخته شد و وارد سامانه شدید. نیازی به تأیید ایمیل نیست.')
      } else if (mode === 'recovery') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (authError) throw authError
        setNotice('اگر حسابی با این ایمیل وجود داشته باشد، راهنمای بازیابی رمز عبور ارسال خواهد شد.')
      } else {
        setRememberSession(rememberMe)
        const normalizedEmail = email.trim().toLowerCase()
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
        if (authError) throw authError
        const { data: accountProfile, error: accountProfileError } = await supabase.from('employee_profiles').select('role,is_active').eq('id', data.user.id).maybeSingle()
        if (accountProfileError) throw accountProfileError
        setSession(data.session)
        setRememberedEmail(rememberMe ? normalizedEmail : '')
        await loadProfile(data.user)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'عملیات انجام نشد. دوباره تلاش کنید.')
    } finally { setBusy(false) }
  }


  const updatePassword = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (newPassword.length < 8) { setError('رمز عبور باید حداقل ۸ کاراکتر باشد.'); return }
    if (newPassword !== confirmNewPassword) { setError('تکرار رمز عبور با رمز جدید یکسان نیست.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) throw updateError
      setNotice('رمز عبور با موفقیت تغییر کرد. اکنون می‌توانید وارد شوید.')
      await supabase.auth.signOut()
      setSession(null); setProfile(null); setMode('login'); setNewPassword(''); setConfirmNewPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'تغییر رمز انجام نشد.') }
    finally { setBusy(false) }
  }

  const uploadProfilePhoto = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !session?.user || !photo) { setError('لطفاً یک عکس پروفایل انتخاب کنید.'); return }
    if (!photo.type.startsWith('image/')) { setError('فقط فایل تصویری قابل قبول است.'); return }
    if (photo.size > 10 * 1024 * 1024) { setError('حجم عکس نباید بیشتر از ۱۰ مگابایت باشد.'); return }
    setBusy(true); setError(''); setNotice('')
    let timeoutId: number | undefined
    try {
      let uploadFile = photo
      try {
        if ('createImageBitmap' in window) {
          const bitmap = await createImageBitmap(photo)
          const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
          const context = canvas.getContext('2d')
          if (context) { context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82)); if (blob) uploadFile = new File([blob], 'profile.jpg', { type: 'image/jpeg' }) }
          bitmap.close()
        }
      } catch { /* Keep original photo if resizing is unavailable. */ }
      const extension = uploadFile.type === 'image/png' ? 'png' : uploadFile.type === 'image/webp' ? 'webp' : 'jpg'
      const path = session.user.id + '/profile-' + Date.now() + '.' + extension
      const uploadPromise = supabase.storage.from('employee-profile-photos').upload(path, uploadFile, { upsert: false, contentType: uploadFile.type || 'image/jpeg' })
      const timeoutPromise = new Promise<never>((_, reject) => { timeoutId = window.setTimeout(() => reject(new Error('بارگذاری بیش از ۴۵ ثانیه طول کشید. اینترنت را بررسی کنید و دوباره تلاش کنید.')), 45000) })
      const { error: uploadError } = await Promise.race([uploadPromise, timeoutPromise])
      if (timeoutId) window.clearTimeout(timeoutId)
      if (uploadError) throw uploadError
      const { data: updatedProfile, error: updateError } = await supabase.from('employee_profiles').update({ avatar_path: path }).eq('id', session.user.id).select('id').maybeSingle()
      if (updateError) throw updateError
      if (!updatedProfile) throw new Error('عکس بارگذاری شد اما ثبت آن در پروفایل انجام نشد. لطفاً یک بار خارج و دوباره وارد شوید یا با پشتیبانی تماس بگیرید.')
      await loadProfile(session.user); setPhoto(null); setNotice('عکس پروفایل ذخیره شد. اکنون می‌توانید وارد سامانه شوید.')
    } catch (err) { setError(err instanceof Error ? err.message : 'ذخیره عکس انجام نشد. دوباره تلاش کنید.') }
    finally { if (timeoutId) window.clearTimeout(timeoutId); setBusy(false) }
  }

  const deleteEmployee = async (id: string, displayName: string) => {
    if (!supabase || !window.confirm(`حساب «${displayName}» و دسترسی ورود او حذف شود؟ این کار قابل بازگشت نیست.`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: deleteError } = await supabase.functions.invoke('admin-delete-employee', { body: { user_id: id } })
      if (deleteError) throw deleteError
      setNotice('حساب کارمند و دسترسی ورود او حذف شد.')
      await loadPortalData()
      await loadPending()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف حساب انجام نشد.')
    } finally { setBusy(false) }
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

  const openSpecialPanels = (audience:'vendor'|'welfare_manager'|'hospital_president'='vendor') => {
    setSpecialPanelAudience(audience)
    setSpecialPanelsOpen(true)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    clearRememberedSession()
    setSession(null); setProfile(null); setPending([]); setColleagues([]); setRequests([]); setAnnouncements([]); setMarketVendors([]); setMarketProducts([]); setMyMarketOrders([]); setMarketVendorCards({}); setSelectedMarketBooth(null); setSelectedMarketProduct(null); setMarketCategory(null); setShowMyMarketOrders(false); setSpecialPanelsOpen(false); setMode('login'); setPage('خانه')
  }

  const filteredColleagues = useMemo(() => colleagues.filter(person =>
    [person.display_name, person.department || '', person.job_title || ''].join(' ').toLowerCase().includes(query.toLowerCase())
  ), [colleagues, query])

  if (profile?.role === 'vendor' || (profile?.role !== 'admin' && (specialPanelsOpen || profile?.role === 'welfare_manager' || profile?.role === 'hospital_president'))) return <VendorApp initialAudience={specialPanelsOpen ? specialPanelAudience : profile?.role === 'vendor' ? 'vendor' : profile?.role === 'hospital_president' ? 'hospital_president' : 'welfare_manager'} vendorOnly={profile?.role === 'vendor'} onExit={() => { if (profile?.role === 'vendor') void signOut(); else { setSpecialPanelsOpen(false); setPage('خانه') } }} />

  if (!supabase) return <AuthShell><AuthHeader/><h1>اتصال سامانه تنظیم نشده است</h1><p>متغیرهای VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY را در تنظیمات میزبان وارد کنید.</p></AuthShell>
  if (loading) return <AuthShell><AuthHeader/><p>در حال بررسی وضعیت حساب…</p></AuthShell>

  if (mode === 'new-password' && session) return <AuthShell>
    <AuthHeader/>
    <form className="auth-form" onSubmit={updatePassword}>
      <h1>تعیین رمز عبور جدید</h1><label>رمز عبور جدید</label>
      <input type="password" name="new-password" minLength={8} required autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="حداقل ۸ کاراکتر"/>
      <label>تکرار رمز عبور جدید</label><input type="password" name="confirm-new-password" minLength={8} required autoComplete="new-password" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} placeholder="رمز عبور را دوباره وارد کنید"/>
      <button className="primary-btn" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : 'ذخیره رمز عبور'}</button>
    </form>
    <Messages error={error} notice={notice}/>
  </AuthShell>

  if (session && profile?.role === 'employee' && !profile.avatar_path) return <AuthShell>
    <AuthHeader/>
    <form className="auth-form" onSubmit={uploadProfilePhoto}>
      <h1>تکمیل ثبت‌نام</h1>
      <p>برای ادامه و ورود به سامانه، بارگذاری عکس پروفایل الزامی است.</p>
      <label>عکس پروفایل</label>
      <input type="file" accept="image/*" required onChange={e => setPhoto(e.target.files?.[0] || null)}/>
      <button className="primary-btn" disabled={busy || !photo}>{busy ? 'در حال بارگذاری…' : 'ذخیره عکس و ادامه'}</button>
    </form>
    <Messages error={error} notice={notice}/>
    <button className="text-action" onClick={signOut}>خروج از حساب</button>
  </AuthShell>

  

  if (!session || !profile) return <AuthShell>
    <AuthHeader/>
    <div className="auth-tabs">
      <button className={mode === 'login' ? 'selected' : ''} onClick={() => {setMode('login');setError('');setNotice('')}}>ورود کارکنان</button>
      <button className={mode === 'signup' ? 'selected' : ''} onClick={() => {setMode('signup');setError('');setNotice('')}}>ثبت‌نام کارکنان</button>
    </div>
    <form className="auth-form" onSubmit={submitAuth}>
      <h1>{mode === 'signup' ? 'ایجاد حساب کارمند' : mode === 'recovery' ? 'بازیابی رمز عبور' : 'ورود به سامانه'}</h1>
      <label>ایمیل</label><input type="email" name="username" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com"/>
      {mode !== 'recovery' && <><label>رمز عبور</label><input type="password" name="password" required minLength={mode === 'signup' ? 8 : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="رمز عبور"/></>}
      {mode === 'login' && <label className="remember-option"><input type="checkbox" checked={rememberMe} onChange={e => { const checked=e.target.checked; setRememberMe(checked); if(!checked) setRememberedEmail('') }}/> مرا به خاطر بسپار</label>}
      <button className="primary-btn" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : mode === 'signup' ? 'ثبت‌نام و ورود' : mode === 'recovery' ? 'ارسال راهنمای بازیابی' : 'ورود'}</button>
      {mode === 'login' && <button type="button" className="text-action" onClick={() => {setMode('recovery');setError('');setNotice('')}}>بازیابی رمز عبور</button>}
      {mode === 'recovery' && <button type="button" className="text-action" onClick={() => setMode('login')}>بازگشت به ورود</button>}
    </form>
    <Messages error={error} notice={notice}/>
    <button type="button" className="text-action" onClick={() => setSpecialPanelsOpen(true)}>ورود به پنل‌های اختصاصی</button>
  </AuthShell>


  const isAdmin = profile.role === 'admin'
  const appName = settings?.app_name || 'شهروند مدنی'
  const appTagline = settings?.app_tagline || 'جامعه دیجیتال کارکنان بیمارستان مدنی'
  const pageTitle = page === 'خانه' ? (settings?.welcome_title || 'یک جامعه؛ هزاران فرصت همکاری') : page
  const activeRequests = requests.filter(item => item.status === 'pending').length

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand-mark"><Building2 size={23}/></div>
      <div className="brand"><strong>{appName}</strong><span>{appTagline}</span></div>
      <div className="top-actions">
        
        <button className="icon-btn notification" aria-label="اعلان‌ها" onClick={() => setPage('اطلاعیه‌ها')}><Bell size={19}/>{announcements.length > 0 && <i/>}</button>
        <span className="user-chip">{profile.display_name || session.user.email}</span>
        <button className="login-btn" onClick={signOut}><LogOut size={17}/> خروج</button>
      </div>
    </header>
    <div className="layout">
      <main className="main-content">
        {page !== 'خانه' && <div className="welcome-row">
          <div><div className="eyebrow">بیمارستان مدنی · سامانه کارکنان</div><h1>{pageTitle}</h1><p>ابزارهای ارتباط و همکاری کارکنان بیمارستان مدنی.</p></div>
          <div className="date-chip"><CalendarDays size={17}/> حساب {isAdmin ? 'مدیر' : 'کارمند فعال'}</div>
        </div>}

        {page === 'خانه' && <>
          <section className="hero-card"><div className="hero-content"><span className="hero-tag">کنار هم، قوی‌تر</span><h2>{settings?.welcome_title || 'یک جامعه؛ هزاران فرصت همکاری'}</h2><button onClick={() => setPage('همکاران')} className="hero-btn">مشاهده همکاران <ChevronLeft size={17}/></button></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-building"><Building2 size={74}/><span>مدنی</span></div></div></section>
          {isAdmin && <section className="stats-grid">
            <Stat icon={Users} value={String(colleagues.length)} label="کارکنان فعال" hint="برای مشاهده فهرست لمس کنید" onClick={() => { setQuery(''); void loadPortalData(); setPage('همکاران') }}/>
            <Stat icon={ArrowLeftRight} value={String(requests.length)} label="درخواست‌های ثبت‌شده" hint="برای مشاهده همه درخواست‌ها لمس کنید" onClick={() => { void loadPortalData(); setPage('درخواست‌های من') }}/>
            <Stat icon={Activity} value={String(activeRequests)} label="در انتظار بررسی" hint="برای بررسی و تصمیم‌گیری لمس کنید" onClick={() => { void loadPending(); void loadPortalData(); setPage('مدیریت') }}/>
          </section>}
          <div className="section-heading"><div><h2>دسترسی سریع</h2><p>از بخش موردنظر خود شروع کنید.</p></div></div>
          <section className="quick-grid">
            <Quick emoji="📰" icon={Newspaper} title="اخبار بیمارستان" text="تازه‌ترین خبرها و اطلاعیه‌ها" onClick={() => setPage('اخبار بیمارستان')}/>
            <Quick emoji="🛍️" icon={Store} title="بازارچه" text="دسترسی به بازارچه کارکنان" onClick={() => setPage('بازارچه')}/>
            <Quick emoji="💳" icon={Wallet} title="حقوق و کارانه" text="اطلاعات و پیگیری حقوق و کارانه" onClick={() => setPage('حقوق و کارانه')}/>
            <Quick emoji="💬" icon={MessageCircle} title="درد دل" text="ثبت و پیگیری پیام‌های کارکنان" onClick={() => setPage('درد دل')}/>
            <Quick emoji="📢" icon={Megaphone} title="تبلیغات" text="مشاهده آگهی‌ها و معرفی خدمات" onClick={() => setPage('تبلیغات')}/>
            <Quick emoji="☕" icon={Coffee} title="امور رفاهی" text="خدمات و امکانات رفاهی کارکنان" onClick={() => setPage('امور رفاهی')}/>
            <Quick emoji="☎️" icon={Contact} title="روابط عمومی" text="ارتباط با روابط عمومی بیمارستان" onClick={() => setPage('روابط عمومی')}/>
            <Quick emoji="🛒" icon={ShoppingCart} title="خرید و فروش" text="آگهی‌های خرید و فروش کارکنان" onClick={() => setPage('خرید و فروش')}/>
            <Quick emoji="🛠️" icon={Bug} title="ثبت خطا و تجربه" text="گزارش مشکل‌ها و ثبت تجربه‌های شما" onClick={() => setPage('ثبت خطا و تجربه')}/>
            <Quick emoji="🤝" icon={Heart} title="همدلی" text="همراهی و حمایت از همکاران" onClick={() => setPage('همدلی')}/>
            <Quick emoji="📚🩺" title="آموزش" text="آموزش پزشکان و غیرپزشکان" onClick={() => { setLearningAudience(null); setPage('آموزش') }}/>
            <Quick emoji="🏢" title="پنل‌های اختصاصی" text="غرفه‌داران، ریاست بیمارستان، امور رفاهی و آموزش" className="quick-card-special-panels" onClick={() => setPage('پنل‌های اختصاصی')}/>
            <Quick emoji="🔄" icon={Download} title="آپدیت و بروزرسانی" text="بررسی و دریافت نسخه جدید برنامه" onClick={() => { setUpdateCheckState('idle'); setUpdateCheckError(''); setPage('آپدیت و بروزرسانی') }}/>
          </section>
        </>}


        {page === 'پنل‌های اختصاصی' && <section className="panel" dir="rtl"><div className="panel-title"><div><h2>مرکز پنل‌های اختصاصی</h2><p>پنل موردنظر را انتخاب کنید؛ ورود با همان حساب و دسترسی ثبت‌شده در سامانه انجام می‌شود.</p></div><Users size={30}/></div><section className="quick-grid"><Quick emoji="🏪" icon={Store} title="پنل غرفه‌داران" text="مدیریت غرفه، محصولات و سفارش‌ها" onClick={() => void openSpecialPanels('vendor')}/><Quick emoji="🏥" icon={Building2} title="ریاست بیمارستان" text="دسترسی اختصاصی ریاست بیمارستان" onClick={() => void openSpecialPanels('hospital_president')}/><Quick emoji="☕" icon={Coffee} title="مدیریت امور رفاهی" text="مدیریت قراردادها و خدمات رفاهی" onClick={() => void openSpecialPanels('welfare_manager')}/><Quick emoji="📚" icon={BookOpen} title="امور آموزش" text="دوره‌ها و برنامه‌های آموزشی پزشکان و کارکنان" onClick={() => {setLearningAudience(null);setPage('آموزش')}}/><Quick emoji="🤝" icon={Heart} title="امور رفاهی کارکنان" text="مشاهده خدمات و امکانات رفاهی" onClick={() => setPage('امور رفاهی')}/>{isAdmin&&<Quick emoji="⚙️" icon={ShieldCheck} title="مدیریت سامانه" text="مدیریت کاربران و دسترسی‌های ویژه" onClick={() => setPage('مدیریت')}/>}</section></section>}

        {page === 'آموزش' && <section className="panel" dir="rtl">
          <div className="panel-title"><div><h2>{learningAudience ? 'آموزش '+learningAudience : 'مرکز آموزش شهروند مدنی'}</h2><p>{learningAudience ? 'مسیر آموزشی ویژه '+learningAudience : 'لطفاً گروه آموزشی خود را انتخاب کنید'}</p></div><BookOpen size={30}/></div>
          {!learningAudience ? <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,230px),1fr))',gap:18,marginTop:22}}>
            <button type="button" onClick={()=>setLearningAudience('پزشکان')} style={{border:0,borderRadius:22,padding:24,minHeight:190,textAlign:'right',color:'#fff',background:'linear-gradient(135deg,#087bd5,#064b9e)',boxShadow:'0 10px 25px rgba(0,91,170,.2)',display:'flex',flexDirection:'column',alignItems:'flex-start',justifyContent:'space-between',gap:16,cursor:'pointer'}}>
              <span style={{display:'flex',alignItems:'center',gap:12}}><span style={{background:'rgba(255,255,255,.16)',padding:13,borderRadius:16}}><Stethoscope size={38}/></span><strong style={{fontSize:23}}>آموزش پزشکان</strong></span>
              <span style={{fontSize:14,color:'#e3f3ff'}}>دوره‌ها و برنامه‌های آموزشی ویژه پزشکان</span><span style={{alignSelf:'flex-end',fontSize:14}}>ورود به بخش پزشکان ←</span>
            </button>
            <button type="button" onClick={()=>setLearningAudience('غیرپزشکان')} style={{border:0,borderRadius:22,padding:24,minHeight:190,textAlign:'right',color:'#fff',background:'linear-gradient(135deg,#159b83,#08705e)',boxShadow:'0 10px 25px rgba(0,120,96,.18)',display:'flex',flexDirection:'column',alignItems:'flex-start',justifyContent:'space-between',gap:16,cursor:'pointer'}}>
              <span style={{display:'flex',alignItems:'center',gap:12}}><span style={{background:'rgba(255,255,255,.16)',padding:13,borderRadius:16}}><Users size={38}/></span><strong style={{fontSize:23}}>آموزش غیرپزشکان</strong></span>
              <span style={{fontSize:14,color:'#e5fff7'}}>دوره‌ها و برنامه‌های آموزشی ویژه کارکنان</span><span style={{alignSelf:'flex-end',fontSize:14}}>ورود به بخش غیرپزشکان ←</span>
            </button>
          </div> : <div style={{marginTop:20}}>
            <button type="button" className="refresh-btn" onClick={()=>setLearningAudience(null)}>← بازگشت به انتخاب گروه</button>
            <div className="learning-guide" style={{marginTop:18,display:'grid',gap:12}}>
              <article className="announcement-row"><div className="notice-icon"><Video size={21}/></div><div><strong>آموزش آنلاین و ویدیوکنفرانس</strong><p>کلاس‌های زنده و جلسات آموزشی آنلاین {learningAudience}</p></div></article>
              <article className="announcement-row"><div className="notice-icon"><FileVideo size={21}/></div><div><strong>آموزش آفلاین</strong><p>مشاهده ویدیوها، جزوه‌ها و متن‌های آموزشی در هر زمان</p></div></article>
              <article className="announcement-row"><div className="notice-icon"><ClipboardList size={21}/></div><div><strong>آزمون آنلاین</strong><p>شرکت در آزمون‌های اینترنتی و مشاهده نتیجه</p></div></article>
            </div>
            <p className="demo-note">این صفحه ساختار انتخاب گروه و امکانات آموزشی را نمایش می‌دهد؛ برای فعال شدن کلاس زنده، بارگذاری محتوا و آزمون، باید سامانه مدیریت آموزش و سرویس ویدیوکنفرانس متصل شود.</p>
          </div>}
        </section>}
        {page === 'آپدیت و بروزرسانی' && <section className="panel" dir="rtl">
          <div className="panel-title"><div><h2>آپدیت و بروزرسانی</h2><p>بررسی انتشار نسخه جدید شهروند مدنی</p></div><Download size={30}/></div>
          <div className="update-panel">
            <p>برای اطلاع از انتشار نسخه جدید، وضعیت بروزرسانی را بررسی کنید.</p>
            <button type="button" className="refresh-btn" disabled={updateCheckState==='checking'} onClick={async()=>{
              setUpdateCheckState('checking');setUpdateCheckError('');
              try{
                const response=await fetch('https://raw.githubusercontent.com/topaltopalchi-ship-it/citizen-madani/feature/dashboard-training-update-from-894/public/update.json?ts='+Date.now(),{cache:'no-store'});
                if(!response.ok)throw new Error('اطلاعات انتشار نسخه جدید هنوز در دسترس نیست.');
                const data=await response.json();
                if(!data || typeof data.versionName!=='string' || typeof data.versionCode!=='number' || typeof data.apkUrl!=='string' || !/^https:\/\//.test(data.apkUrl))throw new Error('اطلاعات بروزرسانی معتبر نیست.');
                setUpdateInfo(data);setUpdateCheckState('available');
              }catch(error){setUpdateInfo(null);setUpdateCheckState('unavailable');setUpdateCheckError(error instanceof Error?error.message:'بررسی بروزرسانی انجام نشد.')}
            }}><RefreshCw size={16}/> {updateCheckState==='checking'?'در حال بررسی…':'بررسی بروزرسانی'}</button>
            {updateCheckState==='available' && updateInfo && <div className="message success-message"><strong>اطلاعات نسخه جدید دریافت شد: {updateInfo.versionName}</strong>{updateInfo.releaseNotes&&<p>{updateInfo.releaseNotes}</p>}<a href={updateInfo.apkUrl} target="_blank" rel="noreferrer">دریافت فایل نصب نسخه جدید</a></div>}
            {updateCheckState==='unavailable' && <div className="message">{updateCheckError || 'در حال حاضر اطلاعات نسخه جدید منتشر نشده است.'}</div>}
            {updateCheckState==='idle' && <p className="demo-note">پس از انتشار نسخه جدید و ثبت اطلاعات رسمی آن، جزئیات و لینک دریافت در همین قسمت نمایش داده می‌شود.</p>}
          </div>
        </section>}
        {page === 'ثبت خطا و تجربه' && profile && <ClinicalLearningReports userId={profile.id} role={profile.role} />}

        {page === 'همدلی' && profile && <EmpathyCenter userId={profile.id} role={profile.role} />}

        {page === 'همکاران' && <section className="panel">
          <div className="panel-title"><div><h2>فهرست همکاران</h2><p>فقط پروفایل کارکنان فعال نمایش داده می‌شود.</p></div><span className="count-pill">{filteredColleagues.length} نفر</span></div>
          <div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="جست‌وجوی نام، سمت یا بخش..."/></div>
          <div className="people-list">{filteredColleagues.map(person => <div className="person-row" key={person.id}><div className="avatar">{(person.display_name || 'ک').slice(0,1)}{person.avatar_url && <img src={person.avatar_url} alt={`عکس ${person.display_name}`} loading="lazy" onError={event => event.currentTarget.remove()}/>}</div><div className="person-info"><strong>{person.display_name}</strong><span>{person.job_title || 'کارمند'} · {person.department || 'بخش ثبت نشده'}</span></div><span className="online-dot">فعال</span></div>)}</div>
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
          <div className="request-list">{requests.map(item => <div className="request-row" key={item.id}><div className="request-symbol"><ArrowLeftRight/></div><div className="request-info"><strong>{item.request_type}</strong><span>{item.from_unit} ← {item.to_unit}</span>{item.note && <small>{item.note}</small>}{isAdmin && <small>درخواست‌دهنده: {colleagues.find(person => person.id === item.employee_id)?.display_name || 'نام همکار در دسترس نیست'}</small>}</div><span className={item.status === 'pending' ? 'status-pending' : 'count-pill'}>{statusLabel(item.status)}</span>{isAdmin && item.status === 'pending' && <div className="review-actions"><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'approved')}>تأیید</button><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'rejected')}>رد</button></div>}</div>)}</div>}
        </section>}

        {(page === 'اطلاعیه‌ها' || page === 'اخبار بیمارستان') && <section className="panel">
          <div className="panel-title"><div><h2>{page === 'اخبار بیمارستان' ? 'اخبار بیمارستان' : 'اطلاعیه‌های بیمارستان'}</h2><p>خبرها و اطلاعیه‌های منتشرشده برای کارکنان</p></div><span className="count-pill">{(page === 'اخبار بیمارستان' ? announcements.filter(item => item.category === 'اخبار بیمارستان') : announcements).length} مورد</span></div>
          {(page === 'اخبار بیمارستان' ? announcements.filter(item => item.category === 'اخبار بیمارستان') : announcements).length === 0 ? <div className="empty-state"><Bell size={32}/><strong>مطلبی منتشر نشده است</strong></div> : (page === 'اخبار بیمارستان' ? announcements.filter(item => item.category === 'اخبار بیمارستان') : announcements).map(item => <article className="announcement-row" key={item.id}><div className="notice-icon"><Bell size={19}/></div><div><strong>{item.title}</strong><p>{item.body}</p><small>{item.category} · {item.priority === 'important' ? 'مهم' : 'اطلاعیه'} · {item.published_at ? new Date(item.published_at).toLocaleDateString('fa-IR') : ''}</small></div></article>)}
        </section>}

        {page === 'درد دل' && <section className="complaint-page">
          <div className="complaint-hero">
            <div className="complaint-art" aria-hidden="true">
              <div className="complaint-heart"><Heart size={104} strokeWidth={1.4}/><Users size={48} strokeWidth={1.5}/></div>
              <span className="complaint-pen">✒</span>
            </div>
            <div className="complaint-heading">
              <h2>درد دل</h2>
              <p>حرف‌ها و پیشنهادهایت را<br/>با رئیس بیمارستان در میان بگذار.</p>
            </div>
          </div>
          <div className="complaint-actions">
            <button type="button" className={`complaint-key complaint-audio ${complaintMode === 'audio' ? 'selected' : ''}`} onClick={() => { setComplaintSent(false); setComplaintError(''); setComplaintMode('audio') }}>
              <div className="complaint-illustration"><Mic size={58} strokeWidth={1.7}/><span className="sound-wave">▂ ▅ ▇ ▄ ▆ ▂</span></div>
              <div className="complaint-copy"><strong>ثبت صوتی</strong><span>بیان پیام با صدا</span></div><ChevronLeft className="complaint-arrow" size={25}/>
            </button>
            <button type="button" className={`complaint-key complaint-text ${complaintMode === 'text' ? 'selected' : ''}`} onClick={() => { setComplaintSent(false); setComplaintError(''); setComplaintMode('text') }}>
              <div className="complaint-illustration"><ClipboardList size={58} strokeWidth={1.5}/><span className="pen-mark">✒</span></div>
              <div className="complaint-copy"><strong>ثبت متنی</strong><span>نوشتن پیام</span></div><ChevronLeft className="complaint-arrow" size={25}/>
            </button>
          </div>
          {complaintMode === 'text' && <div className="complaint-editor">
            {complaintSent ? <div className="complaint-sent" role="status">
              <CheckCircle2 size={42}/>
              <strong>درد دل شما با موفقیت ارسال شد.</strong>
              <span>پیام شما برای بررسی ثبت شد.</span>
              <button type="button" className="complaint-record-btn" onClick={() => { setComplaintSent(false); setComplaintText(''); setComplaintError('') }}>ثبت پیام جدید</button>
            </div> : <>
              <label htmlFor="complaint-message">متن درد دل یا پیشنهاد شما</label>
              <textarea id="complaint-message" autoFocus value={complaintText} onChange={event => setComplaintText(event.target.value)} rows={6} placeholder="پیام خود را اینجا بنویسید..."/>
              <p>برای تایپ، داخل کادر بالا لمس کنید تا صفحه‌کلید باز شود.</p>
              <button type="button" className="complaint-record-btn complaint-send-btn" disabled={complaintSending || !complaintText.trim()} onClick={() => void submitTextComplaint()}>
                {complaintSending ? 'در حال ارسال…' : 'ارسال پیام'} <ChevronLeft size={19}/>
              </button>
              {complaintError && <p className="complaint-error" role="alert">{complaintError}</p>}
            </>}
          </div>}
          {complaintMode === 'audio' && <div className="complaint-editor">
            {complaintSent ? <div className="complaint-sent" role="status">
              <CheckCircle2 size={42}/>
              <strong>پیام صوتی شما با موفقیت ارسال شد.</strong>
              <span>صدای شما به‌صورت خصوصی برای بررسی مدیریت ثبت شد.</span>
              <button type="button" className="complaint-record-btn" onClick={() => { setComplaintSent(false); setComplaintAudioUrl(''); complaintAudioBlobRef.current = null; setComplaintError('') }}>ثبت پیام جدید</button>
            </div> : <>
              <strong>ضبط پیام صوتی</strong>
              <p>برای شروع، دکمه زیر را بزنید و در صورت درخواست گوشی، اجازه استفاده از میکروفن را بدهید.</p>
              {!complaintRecording
                ? <button type="button" className="complaint-record-btn" onClick={() => void startComplaintRecording()}><Mic size={20}/> شروع ضبط صدا</button>
                : <button type="button" className="complaint-record-btn recording" onClick={stopComplaintRecording}><span className="record-dot"/> پایان ضبط</button>}
              {complaintAudioUrl && <audio className="complaint-audio-preview" controls src={complaintAudioUrl}/>}
              {complaintAudioUrl && <button type="button" className="complaint-record-btn complaint-send-btn" disabled={complaintSending || complaintRecording} onClick={() => void submitAudioComplaint()}>
                {complaintSending ? 'در حال ارسال…' : 'ارسال پیام صوتی'} <ChevronLeft size={19}/>
              </button>}
              {complaintError && <p className="complaint-error" role="alert">{complaintError}</p>}
              {complaintAudioUrl && <p>صدای شما ضبط شد؛ پس از بازبینی، دکمه ارسال را بزنید.</p>}
            </>}
          </div>}
          <EmployeeComplaintReplies userId={session.user.id}/>
        </section>}

        {page === 'بازارچه' && <section className="marketplace-panel marketplace-luxury" dir="rtl">
          {marketCategory === null && <>
          <div className="marketplace-intro">بهترین خدمات و پیشنهادهای ویژه برای همکاران بیمارستان مدنی</div>
          <div className="marketplace-hero">
            <div className="marketplace-hero-art"><span className="marketplace-hero-spark">✦</span><span className="marketplace-handbag"><ShoppingBag size={92} strokeWidth={1.5}/></span><span className="marketplace-gift">🎁</span></div>
            <div className="marketplace-hero-copy"><h2>بازارچه</h2><p>با بهترین خدمات و پیشنهادها</p><span>ویژه همکاران مدنی</span></div>
          </div>
          <div className="marketplace-category-heading"><div><strong>دسته‌بندی‌های بازارچه</strong><span>دسته موردنظرت را انتخاب کن و غرفه‌ها را ببین</span></div><b>۱۶ دسته</b></div>
          <div className="marketplace-grid marketplace-grid-modern">
            <button type="button" className="market-tile market-home" onClick={() => setMarketCategory('لوازم خانگی')}><span className="market-icon market-photo-icon"><img src="/market-categories/home.svg" alt="" loading="lazy"/></span><strong>لوازم خانگی</strong><small>خانه و آشپزخانه</small></button>
            <button type="button" className="market-tile market-food" onClick={() => setMarketCategory('موادغذایی')}><span className="market-icon market-photo-icon"><img src="/market-categories/food.svg" alt="" loading="lazy"/></span><strong>مواد غذایی</strong><small>خوراکی و محصولات روزمره</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('پوشاک و کیف و کفش')}><span className="market-icon market-photo-icon"><img src="/market-categories/fashion.svg" alt="" loading="lazy"/></span><strong>پوشاک و کیف و کفش</strong><small>استایل و اکسسوری</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('آرایشی و بهداشتی')}><span className="market-icon market-photo-icon"><img src="/market-categories/beauty.svg" alt="" loading="lazy"/></span><strong>آرایشی و بهداشتی</strong><small>زیبایی و مراقبت</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('طلا و زیورآلات')}><span className="market-icon market-photo-icon"><img src="/market-categories/jewelry.svg" alt="" loading="lazy"/></span><strong>طلا و زیورآلات</strong><small>طلا، نقره و ساعت</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('موبایل و دیجیتال')}><span className="market-icon market-photo-icon"><img src="/market-categories/mobile.svg" alt="" loading="lazy"/></span><strong>موبایل و دیجیتال</strong><small>گوشی و لوازم جانبی</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('دکوراسیون و صنایع‌دستی')}><span className="market-icon market-photo-icon"><img src="/market-categories/decor.svg" alt="" loading="lazy"/></span><strong>دکوراسیون و صنایع‌دستی</strong><small>زیبایی خانه و دست‌سازها</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('خودرو و خدمات خودرو')}><span className="market-icon market-photo-icon"><img src="/market-categories/auto.svg" alt="" loading="lazy"/></span><strong>خودرو و خدمات خودرو</strong><small>لوازم و سرویس خودرو</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('سفر و گردشگری')}><span className="market-icon market-photo-icon"><img src="/market-categories/travel.svg" alt="" loading="lazy"/></span><strong>سفر و گردشگری</strong><small>تور، هتل و اقامت</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('ورزش و تفریح')}><span className="market-icon market-photo-icon"><img src="/market-categories/sport.svg" alt="" loading="lazy"/></span><strong>ورزش و تفریح</strong><small>سلامت و سرگرمی</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('کودک و خانواده')}><span className="market-icon market-photo-icon"><img src="/market-categories/kids.svg" alt="" loading="lazy"/></span><strong>کودک و خانواده</strong><small>نیازهای کودک و نوزاد</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('کتاب و آموزش')}><span className="market-icon market-photo-icon"><img src="/market-categories/books.svg" alt="" loading="lazy"/></span><strong>کتاب و آموزش</strong><small>یادگیری و نوشت‌افزار</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('خوراکی‌های خانگی')}><span className="market-icon market-photo-icon"><img src="/market-categories/homemade.svg" alt="" loading="lazy"/></span><strong>خوراکی‌های خانگی</strong><small>دست‌پخت و شیرینی خانگی</small></button>
            <button type="button" className="market-tile" onClick={() => setMarketCategory('خدمات و مشاغل')}><span className="market-icon market-photo-icon"><img src="/market-categories/services.svg" alt="" loading="lazy"/></span><strong>خدمات و مشاغل</strong><small>خدمات تخصصی و فنی</small></button>
            <button type="button" className="market-tile market-insurance" onClick={() => setMarketCategory('خدمات بیمه')}><span className="market-icon market-photo-icon"><img src="/market-categories/insurance.svg" alt="" loading="lazy"/></span><strong>خدمات بیمه</strong><small>بیمه و مشاوره</small></button>
            <button type="button" className="market-tile market-gifts" onClick={() => setMarketCategory('هدایا و تخفیفات')}><span className="market-icon market-photo-icon"><img src="/market-categories/gifts.svg" alt="" loading="lazy"/></span><strong>ویژه همکاران</strong><small>تخفیف و پیشنهاد اختصاصی</small></button>
          </div>
          <button type="button" className="marketplace-offer" onClick={() => setMarketCategory('هدایا و تخفیفات')}>
            <span className="marketplace-offer-tag">٪ تخفیف ویژه</span><span className="marketplace-offer-copy"><strong>پیشنهاد ویژه</strong><small>تخفیف‌های اختصاصی برای همکاران مدنی</small><b>مشاهده پیشنهادها <ChevronLeft size={16}/></b></span><span className="marketplace-offer-gift">🎁</span>
          </button>
          <button type="button" className="marketplace-back-home" onClick={() => setPage('خانه')}>بازگشت به داشبورد <ChevronLeft size={20}/></button>
          </>}
          {marketCategory && <>
            <div className="market-selection"><strong>{marketCategory}</strong><span>غرفه‌های این دسته</span><button type="button" onClick={() => {setSelectedMarketProduct(null);setMarketOrderQuantity('1');setMarketBuyerPhone('');setMarketDeliveryMethod('تحویل حضوری در بیمارستان مدنی');setMarketDeliveryNote('');setMarketOrderError('');setMarketOrderMessage('');setMarketCategory(null);setSelectedMarketBooth(null)}}>بازگشت به دسته‌ها</button></div>
            {selectedMarketBooth === null ? <section className="market-booths">
              <div className="market-booths-heading"><div><h3>{isAdmin ? 'مدیریت غرفه‌های ثبت‌شده' : 'غرفه‌های بازارچه'}</h3><p>اطلاعات و تصاویر مستقیماً از پنل غرفه‌دار دریافت می‌شوند.</p></div><strong>{marketVendors.filter(v => !marketCategory || marketCategory === 'همه دسته‌ها' || !v.category || v.category === marketCategory).length} غرفه</strong></div>
              {marketVendors.filter(v => marketCategory === 'همه دسته‌ها' || !v.category || v.category === marketCategory).length ? <div className="market-booth-grid">{marketVendors.filter(v => marketCategory === 'همه دسته‌ها' || !v.category || v.category === marketCategory).map(v => <button type="button" className="market-booth-live" key={v.user_id} onClick={() => { setSelectedMarketProduct(null); setMarketOrderQuantity('1'); setMarketBuyerPhone(''); setMarketDeliveryMethod('تحویل حضوری در بیمارستان مدنی'); setMarketDeliveryNote(''); setMarketOrderError(''); setMarketOrderMessage(''); setMarketOrderBusy(false); setSelectedMarketBooth(v.user_id) }}>
                {v.cover_image_path ? <img className="market-booth-cover" src={supabase?.storage.from('vendor-assets').getPublicUrl(v.cover_image_path).data.publicUrl} alt={v.shop_name}/> : <span className="market-booth-symbol"><Store size={30}/></span>}
                <span className="market-booth-number">{v.booth_number ? 'غرفه '+v.booth_number : 'غرفه فعال'}</span><span className="market-booth-name">{v.shop_name?.trim() || (v.booth_number ? 'غرفه '+v.booth_number : 'نام غرفه ثبت نشده')}</span><small>{v.category || 'دسته‌بندی نشده'} · {marketProducts.filter(p => p.vendor_id === v.user_id).length} محصول</small>
              </button>)}</div> : <div className="market-empty-public"><Store size={35}/><strong>هنوز غرفه‌ای در این دسته ثبت نشده است.</strong><span>پس از تکمیل مشخصات توسط غرفه‌دار، غرفه اینجا نمایش داده می‌شود.</span></div>}
            </section> : (() => { const v = marketVendors.find(x => x.user_id === selectedMarketBooth); const products = marketProducts.filter(p => p.vendor_id === selectedMarketBooth); return <section className="vendor-storefront">
              <div className="vendor-store-top"><button type="button" onClick={() => { setSelectedMarketProduct(null); setMarketOrderQuantity('1'); setMarketBuyerPhone(''); setMarketDeliveryMethod('تحویل حضوری در بیمارستان مدنی'); setMarketDeliveryNote(''); setMarketOrderError(''); setMarketOrderMessage(''); setSelectedMarketBooth(null) }}><ChevronLeft size={18}/> بازگشت به غرفه‌ها</button><span className="vendor-rating"><Star size={16} fill="currentColor"/> غرفه {v?.booth_number || 'فعال'}</span></div>
              <div className="vendor-store-banner">
                <div className="vendor-store-logo"><Store size={42}/></div>
                <div><span className="vendor-store-kicker">{v?.category || marketCategory} · غرفه {v?.booth_number || '—'}</span><h3 className="vendor-store-name">{v?.shop_name?.trim() || (v?.booth_number ? 'غرفه '+v.booth_number : 'نام غرفه ثبت نشده')}</h3><p>{v?.description || 'توضیحاتی برای این غرفه ثبت نشده است.'}</p></div>
                {v?.cover_image_path ? <img className="vendor-cover-placeholder" src={supabase?.storage.from('vendor-assets').getPublicUrl(v.cover_image_path).data.publicUrl} alt="کاور غرفه"/> : <div className="vendor-cover-placeholder"><ImagePlus size={32}/><span>تصویر کاور ثبت نشده</span></div>}
              </div>
              <div className="vendor-store-actions">
                {v?.contact_phone ? <a className="vendor-phone-link vendor-phone-action" href={`tel:${toDialablePhone(v.contact_phone)}`} dir="ltr" aria-label={`تماس با ${v.shop_name || 'غرفه‌دار'}`}><Phone size={19}/><span>تماس با غرفه‌دار</span><strong>{v.contact_phone}</strong></a> : <span><Phone size={17}/> شماره تماس ثبت نشده</span>}
                <span><MapPin size={17}/> {v?.workplace || 'محل فعالیت ثبت نشده'}</span>
              </div>
              <div className="vendor-products-heading"><div><Package size={23}/><h3>محصولات غرفه ({products.length})</h3></div><span>محصولات ثبت‌شده توسط غرفه‌دار</span></div>
              {products.length ? <div className="vendor-empty-products">{products.map(p => <article className="vendor-empty-product market-real-product" key={p.id}>{p.image_path ? <img src={supabase?.storage.from('vendor-assets').getPublicUrl(p.image_path).data.publicUrl} alt={p.title}/> : <ImagePlus size={35}/>}<strong>{p.title}</strong>{p.description && <small>{p.description}</small>}{p.price !== null && <b>{Number(p.price).toLocaleString('fa-IR')} تومان</b>}{p.installment_enabled&&<small className="market-installment-badge">فروش اقساطی · {p.installment_count} قسط</small>}<button type="button" className="market-order-button" disabled={!p.is_available} onClick={()=>{setSelectedMarketProduct(p);setMarketOrderQuantity('1');setMarketPaymentMode('cash');setMarketBuyerPhone('');setMarketOrderError('');setMarketOrderMessage('')}}>{p.is_available?'ثبت سفارش':'ناموجود'}</button></article>)}</div> : <div className="market-empty-public">هنوز محصولی برای این غرفه ثبت نشده است.</div>}
              <div className="vendor-store-footer"><span>خرید مطمئن</span><span>ارسال سریع</span><span>پشتیبانی آنلاین</span></div>
                           <div className="market-order-actions"><button type="button" onClick={()=>void loadMyMarketOrders()}>سفارش‌های من</button></div>
               {showMyMarketOrders && <section className="market-orders-panel"><div className="market-orders-title"><h3>پیگیری سفارش‌های من</h3><div><button type="button" onClick={()=>void loadMyMarketOrders()}>به‌روزرسانی</button><button type="button" onClick={()=>setShowMyMarketOrders(false)}>بستن</button></div></div>{marketOrderError&&<p className="market-order-error">{marketOrderError}</p>}{marketOrderMessage&&<p className="market-order-success">{marketOrderMessage}</p>}{myMarketOrders.length ? myMarketOrders.map(o=><article className="market-order-row" key={o.id}><strong>{o.product_title}</strong><span>تعداد: {o.quantity} · {o.total_price===null?'قیمت توافقی':Number(o.total_price).toLocaleString('fa-IR')+' تومان'}</span><span>نوع خرید: {o.payment_mode==='installment'?'اقساطی':'نقدی'}</span><span>وضعیت سفارش: {({pending:'در انتظار تأیید',accepted:'تأیید شده',rejected:'رد شده',preparing:'در حال آماده‌سازی',ready:'آماده تحویل',completed:'تحویل شده',cancelled:'لغو شده'} as Record<string,string>)[o.status] || o.status}</span>{o.payment_mode==='installment'&&<div className="market-installment-panel"><strong>پرداخت اقساط و ارسال رسید</strong>{!marketVendorCards[o.vendor_id]?.bank_card_number&&<small>غرفه‌دار هنوز شماره کارت را ثبت نکرده است؛ برای پرداخت با او تماس بگیرید.</small>}{marketVendorCards[o.vendor_id]?.bank_card_number&&<div className="market-vendor-card-info"><span>شماره کارت غرفه‌دار</span><b dir="ltr">{marketVendorCards[o.vendor_id].bank_card_number.replace(/(.{4})/g,'$1 ').trim()}</b><small>به نام: {marketVendorCards[o.vendor_id].bank_card_holder||'ثبت نشده'}</small><button type="button" onClick={()=>void copyVendorCardNumber(marketVendorCards[o.vendor_id].bank_card_number)}>کپی شماره کارت برای پرداخت</button><small>انتقال وجه را در اپ بانکی انجام دهید و سپس رسید را برای قسط مربوطه بارگذاری کنید.</small></div>}{(o.marketplace_installments||[]).map(i=>{const payment=i.marketplace_installment_payments?.[i.marketplace_installment_payments.length-1];return <div className="market-installment-row" key={i.id}><span>قسط {i.installment_number} · سررسید {new Date(i.due_date+'T12:00:00').toLocaleDateString('fa-IR')}</span><b>{Number(i.amount).toLocaleString('fa-IR')} تومان</b><small>{payment?.status==='approved'?'پرداخت تأیید شد':payment?.status==='pending'?'رسید در انتظار تأیید':payment?.status==='rejected'?'رسید رد شد؛ دوباره ارسال کنید':'پرداخت نشده'}</small>{payment?.vendor_note&&<small>توضیح غرفه‌دار: {payment.vendor_note}</small>}{(!payment||payment.status==='rejected')&&<label className="market-receipt-upload">{marketOrderBusy?'در حال ارسال…':'بارگذاری رسید این قسط'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={marketOrderBusy} onChange={e=>{const file=e.currentTarget.files?.[0];if(file)void submitInstallmentReceipt(i.id,file);e.currentTarget.value=''}}/></label>}</div>})}</div>}<small>{new Date(o.created_at).toLocaleString('fa-IR')}</small></article>) : <p>هنوز سفارشی ثبت نکرده‌اید.</p>}</section>}
               {selectedMarketProduct && <div className="market-order-backdrop" role="presentation" onClick={()=>{setSelectedMarketProduct(null);setMarketOrderQuantity('1');setMarketBuyerPhone('');setMarketDeliveryNote('');setMarketOrderError('');setMarketOrderMessage('')}}><section key={selectedMarketProduct.id+'-'+selectedMarketProduct.vendor_id} className="market-order-dialog" role="dialog" aria-modal="true" aria-label="ثبت سفارش محصول" onClick={e=>e.stopPropagation()}><button type="button" className="market-order-close" onClick={()=>{setSelectedMarketProduct(null);setMarketOrderQuantity('1');setMarketBuyerPhone('');setMarketDeliveryNote('');setMarketOrderError('');setMarketOrderMessage('')}}>×</button><h3>ثبت سفارش · {selectedMarketProduct.title}</h3><p>{selectedMarketProduct.price===null?'قیمت با غرفه‌دار هماهنگ می‌شود':Number(selectedMarketProduct.price).toLocaleString('fa-IR')+' تومان'}</p><form onSubmit={placeMarketOrder}><label>تعداد</label><input type="text" inputMode="text" dir="rtl" value={marketOrderQuantity} onChange={e=>setMarketOrderQuantity(e.target.value)} placeholder="مثلاً ۵ کیلو" required/>{selectedMarketProduct.installment_enabled&&selectedMarketProduct.price!==null&&<><label>روش پرداخت</label><select value={marketPaymentMode} onChange={e=>setMarketPaymentMode(e.target.value as 'cash'|'installment')}><option value="cash">پرداخت نقدی</option><option value="installment">خرید اقساطی</option></select>{marketPaymentMode==='installment'&&<div className="market-installment-preview"><strong>شرایط اقساط غرفه‌دار</strong><span>{selectedMarketProduct.installment_count} قسط · هر {selectedMarketProduct.installment_interval_days} روز</span><span>پیش‌پرداخت: {selectedMarketProduct.installment_down_payment_percent}%</span>{(()=>{const total=Number(selectedMarketProduct.price)*marketQuantityNumber(marketOrderQuantity);const count=selectedMarketProduct.installment_count||3;const percent=selectedMarketProduct.installment_down_payment_percent||0;const first=percent>0?Math.round(total*percent)/100:Math.round(total/count*100)/100;const remaining=percent>0?count-1:count;const next=Math.round(((total-first)/remaining)*100)/100;return <><span>مبلغ پیش‌پرداخت: {first.toLocaleString('fa-IR')} تومان</span><span>مبلغ هر قسط بعدی: {next.toLocaleString('fa-IR')} تومان</span><small>شماره کارت غرفه‌دار و امکان ارسال رسید پس از ثبت سفارش در «سفارش‌های من» نمایش داده می‌شود.</small></>})()}</div>}</>}<label>شماره تماس شما</label><input type="tel" dir="ltr" value={marketBuyerPhone} onChange={e=>setMarketBuyerPhone(e.target.value)} placeholder="09…" required/><label>روش دریافت</label><select value={marketDeliveryMethod} onChange={e=>setMarketDeliveryMethod(e.target.value)}><option>تحویل حضوری در بیمارستان مدنی</option><option>هماهنگی مستقیم با غرفه‌دار</option></select><label>توضیحات سفارش (اختیاری)</label><textarea rows={3} value={marketDeliveryNote} onChange={e=>setMarketDeliveryNote(e.target.value)} placeholder="زمان مناسب تحویل یا توضیحات دیگر"/>{selectedMarketProduct.price!==null && <strong>مبلغ کل: {(Number(selectedMarketProduct.price)*marketQuantityNumber(marketOrderQuantity)).toLocaleString('fa-IR')} تومان</strong>}{marketOrderError&&<p className="market-order-error">{marketOrderError}</p>}<button type="submit" disabled={marketOrderBusy}>{marketOrderBusy?'در حال ثبت سفارش…':'تأیید و ثبت سفارش'}</button></form></section></div>}
               {marketOrderMessage && <p className="market-order-success">{marketOrderMessage}</p>}
             </section> })()}
          </>}
        </section>}
        {page === 'امور رفاهی' && <section className="welfare-page" dir="rtl">
          <div className="welfare-heading"><span className="welfare-plan">طرح ویژه کارکنان</span>
            <div className="welfare-title-row"><span className="welfare-gift">🎁</span><div><h2>امور رفاهی کارکنان</h2><p>تخفیف‌ها و خدمات ویژه کارکنان بیمارستان مدنی</p></div></div>
            <div className="welfare-ribbon">✦ تخفیف ویژه کارکنان ✦</div>
          </div>
          {welfareCategory === null ? <div className="welfare-grid">
            {[
              ['استخر و تفریح','🏊','welfare-pool','تفریح و مجموعه‌های آبی'],['باشگاه ورزشی','🏋️','welfare-gym','ورزش، تناسب اندام و سلامت'],['فروشگاه‌ها','🛍️','welfare-shops','خرید با تخفیف ویژه کارکنان'],
              ['سلامت و دندان‌پزشکی','🩺','welfare-health','درمان، بیمه و خدمات پزشکی'],['رستوران و کافی‌شاپ','☕','welfare-food','غذا و دورهمی‌های دل‌چسب'],
              ['سفر و اقامت','✈️','welfare-travel','هتل، سفر و اقامت'],['آموزش','🎓','welfare-study','دوره‌ها و مهارت‌آموزی'],['خدمات خودرو','🚘','welfare-car','سرویس، تعمیر و نگهداری'],['خدمات خانواده','👨‍👩‍👧','welfare-family','امکانات ویژه خانواده']
            ].map(([label,emoji,style,description]) => <button type="button" className={`welfare-tile ${style}`} key={label} onClick={() => setWelfareCategory(label)}>
              <span className="welfare-tile-art"><span className="welfare-tile-icon">{emoji}</span><span className="welfare-art-spark">✦</span></span>
              <span className="welfare-tile-copy"><strong>{label}</strong><small>{description}</small></span><span className="welfare-tile-arrow">‹</span>
            </button>)}
          </div> : <div className="welfare-contracts">
            <div className="welfare-contracts-head"><button type="button" onClick={() => setWelfareCategory(null)}>بازگشت به دسته‌ها ‹</button><h3>{welfareCategory}</h3></div>
            <WelfareContracts category={welfareCategory}/>
          </div>}
          <div className="welfare-footer">✦ ویژه کارکنان بیمارستان مدنی ✦</div>
        </section>}
        {page === 'روابط عمومی' && <section className="public-relations-board" dir="rtl">
          <div className="public-relations-heading">
            <div className="public-relations-title"><Megaphone size={34}/><div><h2>روابط عمومی</h2><p>تابلوی اطلاع‌رسانی سازمان</p></div></div>
            <span className="public-relations-badge">اطلاعیه‌ها</span>
          </div>
          <div className="public-relations-grid">
            <button type="button" className={publicRelationsCategory === 'بخشنامه‌ها' ? 'active' : ''} onClick={() => setPublicRelationsCategory('بخشنامه‌ها')}>
              <span><FileText size={29}/></span><strong>بخشنامه‌ها</strong>
            </button>
            <button type="button" className={publicRelationsCategory === 'اطلاعیه‌ها' ? 'active' : ''} onClick={() => setPublicRelationsCategory('اطلاعیه‌ها')}>
              <span><Bell size={29}/></span><strong>اطلاعیه‌ها</strong>
            </button>
            <button type="button" className={publicRelationsCategory === 'اخبار سازمان' ? 'active' : ''} onClick={() => setPublicRelationsCategory('اخبار سازمان')}>
              <span><Newspaper size={29}/></span><strong>اخبار سازمان</strong>
            </button>
            <button type="button" className={publicRelationsCategory === 'مناسبت‌ها' ? 'active' : ''} onClick={() => setPublicRelationsCategory('مناسبت‌ها')}>
              <span><CalendarDays size={29}/></span><strong>مناسبت‌ها</strong>
            </button>
          </div>
          <div className="public-relations-latest">
            <div className="public-relations-latest-head">
              <h3>آخرین اطلاعیه‌ها</h3>
              <button type="button" onClick={() => setPublicRelationsCategory('همه اطلاعیه‌ها')}>مشاهده همه</button>
            </div>
            <div className="public-relations-selected">{publicRelationsCategory}</div>
            {announcements.length ? announcements.slice(0, publicRelationsCategory === 'همه اطلاعیه‌ها' ? announcements.length : 5).map(item => <article className="public-relations-row" key={item.id}>
              <span className="public-relations-file"><FileText size={21}/></span>
              <div><strong>{item.title}</strong><small><CalendarClock size={13}/> {item.published_at ? new Date(item.published_at).toLocaleDateString('fa-IR') : new Date(item.created_at).toLocaleDateString('fa-IR')} · {item.priority === 'important' ? 'مهم' : 'اطلاعیه'}</small><p>{item.body}</p></div>
            </article>) : <div className="public-relations-empty"><Bell size={30}/><strong>هنوز اطلاعیه‌ای منتشر نشده است.</strong><span>اطلاعیه‌های روابط عمومی پس از انتشار در این قسمت نمایش داده می‌شوند.</span></div>}
          </div>
          <div className="public-relations-footer">✦ روابط عمومی بیمارستان مدنی ✦</div>
        </section>}
        {page === 'خرید و فروش' && <section className="classified-board" dir="rtl">
          <div className="classified-heading">
            <div className="classified-title"><ShoppingCart size={35}/><div><h2>خرید و فروش کارکنان</h2><p>بازار مبادله و آگهی‌های همکاران بیمارستان مدنی</p></div></div>
            <span className="classified-badge">ویژه کارکنان</span>
          </div>
          <div className="classified-intro"><strong>چه چیزی برای خرید یا فروش داری؟</strong><span>همه همکاران فعال می‌توانند آگهی ثبت کنند؛ آگهی پس از ثبت فوراً برای سایر همکاران نمایش داده می‌شود.</span></div>
          <form className="classified-form" onSubmit={submitClassifiedAd}>
            <h3><ShoppingBag size={21}/> ثبت آگهی فروش جدید</h3>
            <div className="classified-form-grid">
              <label>عنوان آگهی<input required maxLength={100} value={classifiedTitle} onChange={e=>setClassifiedTitle(e.target.value)} placeholder="مثلاً فروش گوشی سامسونگ"/></label>
              <label>دسته‌بندی<select value={classifiedFormCategory} onChange={e=>setClassifiedFormCategory(e.target.value)}>{['خودرو و موتورسیکلت','لوازم خانه و آشپزخانه','موبایل و دیجیتال','پوشاک و اکسسوری','املاک و اجاره','کتاب و آموزش','ورزش و سرگرمی','کودک و خانواده','خدمات و مهارت‌ها','سایر آگهی‌ها'].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>قیمت (تومان)<input inputMode="numeric" value={classifiedPrice} onChange={e=>setClassifiedPrice(e.target.value)} placeholder="در صورت توافقی خالی بگذارید"/></label>
              <label>شماره تماس<input inputMode="tel" value={classifiedPhone} onChange={e=>setClassifiedPhone(e.target.value)} placeholder="شماره تماس جهت هماهنگی"/></label>
              <label className="classified-form-wide">توضیحات<textarea required minLength={5} maxLength={2000} rows={3} value={classifiedDescription} onChange={e=>setClassifiedDescription(e.target.value)} placeholder="مشخصات کالا، وضعیت و شرایط فروش را بنویسید."/></label>
            </div>
            <div className="classified-form-actions"><span>{classifiedMessage}</span><button type="submit" disabled={classifiedSending}>{classifiedSending?'در حال ثبت…':'انتشار آگهی'}</button></div>
          </form>
          <div className="classified-grid">
            {[
              ['خودرو و موتورسیکلت','🚗','آگهی خودرو، موتور و لوازم جانبی'],
              ['لوازم خانه و آشپزخانه','🏠','مبلمان، لوازم برقی و دکوراسیون'],
              ['موبایل و دیجیتال','📱','گوشی، تبلت، لپ‌تاپ و تجهیزات'],
              ['پوشاک و اکسسوری','👕','لباس، کیف، کفش و زیورآلات'],
              ['املاک و اجاره','🏢','خانه، آپارتمان، زمین و رهن و اجاره'],
              ['کتاب و آموزش','📚','کتاب، جزوه و لوازم آموزشی'],
              ['ورزش و سرگرمی','⚽','وسایل ورزشی، هنری و تفریحی'],
              ['کودک و خانواده','🧸','لوازم کودک، اسباب‌بازی و سیسمونی'],
              ['خدمات و مهارت‌ها','🧰','خدمات فنی، آموزشی و تخصصی'],
              ['سایر آگهی‌ها','✦','مواردی که در دسته‌های بالا نیستند']
            ].map(([label,emoji,description]) => <button type="button" className={classifiedCategory === label ? 'classified-tile active' : 'classified-tile'} key={label} onClick={() => setClassifiedCategory(label)}>
              <span className="classified-tile-icon">{emoji}</span><span className="classified-tile-copy"><strong>{label}</strong><small>{description}</small></span><ChevronLeft className="classified-arrow" size={20}/>
            </button>)}
          </div>
          {classifiedCategory && <div className="classified-selected">
            <div><strong>{classifiedCategory}</strong><span>آگهی‌های این دسته</span></div>
            <button type="button" onClick={() => setClassifiedCategory(null)}>نمایش همه آگهی‌ها</button>
          </div>}
          <section className="classified-listings">
            <div className="classified-listings-head"><h3>آگهی‌های همکاران</h3><span>{classifiedAds.filter(ad=>!classifiedCategory||ad.category===classifiedCategory).length} آگهی</span></div>
            <div className="classified-listings-grid">
              {classifiedAds.filter(ad=>!classifiedCategory||ad.category===classifiedCategory).map(ad=><article className="classified-ad-card" key={ad.id}>
                <div className="classified-ad-meta"><span>{ad.category}</span><time>{new Date(ad.created_at).toLocaleDateString('fa-IR')}</time></div>
                <h4>{ad.title}</h4><p>{ad.description}</p>
                <div className="classified-ad-bottom"><strong>{ad.price===null?'توافقی':Number(ad.price).toLocaleString('fa-IR')+' تومان'}</strong><span>ثبت‌کننده: {ad.seller_name}</span></div>
                {ad.contact_phone&&<a href={'tel:'+ad.contact_phone}>تماس با فروشنده: {ad.contact_phone}</a>}
                {ad.employee_id===session?.user.id&&<button type="button" className="classified-ad-delete" onClick={()=>void deleteClassifiedAd(ad.id)}>حذف آگهی من</button>}
              </article>)}
              {!classifiedAds.some(ad=>!classifiedCategory||ad.category===classifiedCategory)&&<div className="classified-empty"><ShoppingBag size={30}/><strong>هنوز آگهی‌ای در این دسته ثبت نشده است.</strong><span>اولین آگهی را شما ثبت کنید.</span></div>}
            </div>
          </section>
          <div className="classified-footer">✦ خرید و فروش امن در جامعه همکاران مدنی ✦</div>
        </section>}
        {page === 'تبلیغات' && <Advertisements />}
        {page === 'حقوق و کارانه' && <section className="panel">
          <div className="panel-title"><div><h2>{page}</h2><p>اطلاعیه‌های عمومی مربوط به حقوق، مزایا و کارانه</p></div></div>
          {announcements.filter(item => item.category === 'حقوق و کارانه').length === 0 ? <div className="empty-state"><Wallet size={34}/><strong>هنوز اطلاعیه‌ای در این بخش منتشر نشده است.</strong></div> : announcements.filter(item => item.category === 'حقوق و کارانه').map(item => <article className="announcement-row" key={item.id}><div className="notice-icon"><Wallet size={19}/></div><div><strong>{item.title}</strong><p>{item.body}</p><small>{item.priority === 'important' ? 'مهم' : 'اطلاعیه'} · {item.published_at ? new Date(item.published_at).toLocaleDateString('fa-IR') : ''}</small></div></article>)}
        </section>}

        {page === 'پروفایل' && <section className="panel profile-panel">
          <div className="profile-avatar"><UserRound size={34}/></div><h2>{profile.display_name || 'کارمند'}</h2>
          <p>{session.user.email}</p><p>{profile.job_title || 'عنوان شغلی ثبت نشده'} · {profile.department || 'بخش ثبت نشده'}</p>
          <span className="count-pill">{isAdmin ? 'مدیر سامانه' : 'کارمند فعال'}</span>
        </section>}

        {page === 'مدیریت' && isAdmin && <section className="panel">
          <WelfareContentManager/>
          <RoleAccessManager/>
          <section className="admin-advertisements"><div className="section-heading"><h2>مدیریت تبلیغات</h2><p>ثبت، انتشار و حذف تبلیغات و پیشنهادهای ویژه توسط مدیر سامانه</p></div><Advertisements manage /></section>
          <div className="panel-title"><div><h2>مدیریت کارکنان</h2><p>همکاران با ایمیل و رمز عبور ثبت‌نام می‌کنند؛ تأیید ایمیل یا تأیید مدیر لازم نیست. بارگذاری عکس پروفایل برای تکمیل ورود الزامی است. در صورت نیاز می‌توانید حسابشان را حذف کنید.</p></div><button className="refresh-btn" onClick={() => {void loadPortalData()}}><RefreshCw size={16}/> بروزرسانی</button></div>
          {colleagues.length === 0 ? <div className="empty-state"><Users/><strong>کارمند فعالی ثبت نشده است.</strong></div> : colleagues.map(item => <div className="staff-row" key={item.id}><div className="staff-icon"><Users/></div><div className="staff-details"><strong>{item.display_name || 'کارمند'}</strong><span>{[item.department,item.job_title].filter(Boolean).join(' · ') || 'اطلاعات تکمیلی ثبت نشده'}</span></div><button type="button" className="small-outline" disabled={busy} onClick={() => void deleteEmployee(item.id, item.display_name || 'کارمند')}><Trash2 size={16}/> حذف حساب</button></div>)}
          <div className="section-heading admin-requests-heading"><h2>درخواست‌های تبادل در انتظار بررسی</h2></div>
          {requests.filter(item => item.status === 'pending').length === 0 ? <p className="demo-note">درخواست در انتظار بررسی وجود ندارد.</p> : requests.filter(item => item.status === 'pending').map(item => <div className="request-row" key={item.id}><div className="request-info"><strong>{item.request_type}</strong><span>{item.from_unit} ← {item.to_unit}</span></div><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'approved')}>تأیید</button><button className="small-outline" disabled={busy} onClick={() => void reviewRequest(item.id,'rejected')}>رد</button></div>)}
        </section>}

        <Messages error={error} notice={notice}/>
        <footer className="footer">{appName} <span>·</span> فضای اختصاصی کارکنان بیمارستان مدنی</footer>
      </main>
    </div>
    {page !== 'خانه' && <button type="button" className="bottom-back-btn" onClick={() => {
      if (selectedMarketBooth) setSelectedMarketBooth(null)
      else if (marketCategory) setMarketCategory(null)
      else setPage('خانه')
    }} aria-label="بازگشت به صفحه قبل"><ChevronLeft size={20}/><span>{selectedMarketBooth ? 'بازگشت به غرفه‌ها' : marketCategory ? 'بازگشت به دسته‌بندی‌ها' : 'بازگشت به داشبورد'}</span></button>}
  </div>
}

function statusLabel(status: string) {
  if (status === 'approved') return 'تأییدشده'
  if (status === 'rejected') return 'ردشده'
  if (status === 'cancelled') return 'لغوشده'
  return 'در انتظار بررسی'
}
function Stat({ icon: Icon, value, label, hint, onClick }: any) {
  return <button type="button" className="stat-card stat-card-button" onClick={onClick} aria-label={`${label}، مشاهده فهرست`}><div className="stat-icon"><Icon size={20}/></div><div><strong>{value}</strong><span>{label}</span><small>{hint}</small></div><ChevronLeft className="stat-arrow" size={17}/></button>
}
function Quick({ emoji, title, text, onClick, className = '' }: any) {
  return <button className={`quick-card ${className}`} onClick={onClick}><div className="quick-icon quick-emoji" aria-hidden="true">{emoji}</div><div><strong>{title}</strong><span>{text}</span></div><ChevronLeft size={18} className="quick-arrow"/></button>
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
