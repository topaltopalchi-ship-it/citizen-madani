import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { ImagePlus, Trash2, Upload, Percent, FileText, MapPin, Phone, Globe, CalendarDays } from 'lucide-react'

type WelfarePartner = {
  id: string
  name: string
  category: string
  subcategory: string | null
  benefit_type: 'discount' | 'installment' | 'special_price' | 'other'
  description: string
  discount_percent: number | null
  installment_terms: string | null
  offer_details: string | null
  address: string | null
  city: string | null
  phone: string | null
  website_url: string | null
  usage_instructions: string | null
  starts_at: string | null
  ends_at: string | null
  status: 'draft' | 'published' | 'archived'
  published_at: string | null
  image_path: string | null
  created_at: string
}

const categories = [
  { value: 'sports', label: 'استخر، ورزش و تفریح' },
  { value: 'shopping', label: 'فروشگاه‌ها' },
  { value: 'food', label: 'رستوران و کافی‌شاپ' },
  { value: 'health', label: 'سلامت و دندان‌پزشکی' },
  { value: 'travel', label: 'سفر و اقامت' },
  { value: 'education', label: 'آموزش' },
  { value: 'services', label: 'خدمات خودرو و خانواده' },
  { value: 'other', label: 'سایر خدمات' },
]
const subcategories: Record<string, { value: string; label: string }[]> = {
  sports: [{ value: 'pool', label: 'استخر و تفریح' }, { value: 'gym', label: 'باشگاه ورزشی' }, { value: 'recreation', label: 'سایر ورزش و تفریح' }],
  services: [{ value: 'vehicle', label: 'خدمات خودرو' }, { value: 'family', label: 'خدمات خانواده' }, { value: 'other', label: 'سایر خدمات' }],
}
const subcategoryLabel = (value: string | null) => Object.values(subcategories).flat().find(item => item.value === value)?.label || ''
const categorySubCode = (label?: string | null) => {
  if (label === 'استخر و تفریح') return 'pool'
  if (label === 'باشگاه ورزشی') return 'gym'
  if (label === 'خدمات خودرو') return 'vehicle'
  if (label === 'خدمات خانواده') return 'family'
  return null
}
const benefitTypes = [
  { value: 'discount', label: 'تخفیف درصدی' },
  { value: 'installment', label: 'پرداخت اقساطی' },
  { value: 'special_price', label: 'قیمت ویژه' },
  { value: 'other', label: 'خدمت یا مزیت دیگر' },
]
const statusLabels: Record<WelfarePartner['status'], string> = { draft: 'پیش‌نویس', published: 'منتشرشده', archived: 'بایگانی‌شده' }
const bucket = 'vendor-assets'
const categoryCode = (label?: string | null) => {
  const aliases: Record<string, string> = {
    'استخر و تفریح': 'sports', 'باشگاه ورزشی': 'sports',
    'فروشگاه‌ها': 'shopping', 'سلامت و دندان‌پزشکی': 'health',
    'رستوران و کافی‌شاپ': 'food', 'سفر و اقامت': 'travel',
    'آموزش': 'education', 'خدمات خودرو': 'services', 'خدمات خانواده': 'services',
  }
  return label ? aliases[label] || categories.find(item => item.label === label)?.value || null : null
}
const categoryLabel = (value: string) => categories.find(item => item.value === value)?.label || value
const dateInput = (value: string | null) => value ? new Date(value).toISOString().slice(0, 10) : ''
const dateIso = (value: string) => value ? new Date(value + 'T00:00:00').toISOString() : null

export default function WelfareContracts({ category, manage = false }: { category?: string | null; manage?: boolean }) {
  const [items, setItems] = useState<WelfarePartner[]>([])
  const [selectedCategory, setSelectedCategory] = useState(categoryCode(category) || categories[0].value)
  const [selectedSubcategory, setSelectedSubcategory] = useState(categorySubCode(category) || (manage ? 'pool' : ''))
  const [name, setName] = useState('')
  const [benefitType, setBenefitType] = useState<WelfarePartner['benefit_type']>('discount')
  const [description, setDescription] = useState('')
  const [discountPercent, setDiscountPercent] = useState('')
  const [installmentTerms, setInstallmentTerms] = useState('')
  const [offerDetails, setOfferDetails] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [phone, setPhone] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [usageInstructions, setUsageInstructions] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [status, setStatus] = useState<WelfarePartner['status']>('published')
  const [image, setImage] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    let query = supabase.from('welfare_partners')
      .select('id,name,category,subcategory,benefit_type,description,discount_percent,installment_terms,offer_details,address,city,phone,website_url,usage_instructions,starts_at,ends_at,status,published_at,image_path,created_at')
      .order('created_at', { ascending: false })
    if (!manage) {
      query = query.eq('status', 'published')
      const code = categoryCode(category)
      if (code) query = query.eq('category', code)
      const sub = categorySubCode(category)
      if (sub) query = query.eq('subcategory', sub)
    }
    const { data, error: loadError } = await query
    if (loadError) setError('دریافت خدمات رفاهی انجام نشد: ' + loadError.message)
    else setItems((data || []) as WelfarePartner[])
  }, [category, manage])

  useEffect(() => { void load() }, [load])

  const imageUrl = (path: string | null) => path && supabase
    ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
    : ''

  const resetForm = () => {
    setEditingId(null); setName(''); setBenefitType('discount'); setDescription(''); setSelectedSubcategory('')
    setDiscountPercent(''); setInstallmentTerms(''); setOfferDetails('')
    setAddress(''); setCity(''); setPhone(''); setWebsiteUrl(''); setUsageInstructions('')
    setStartsAt(''); setEndsAt(''); setStatus('published'); setImage(null)
  }

  const startEdit = (item: WelfarePartner) => {
    setEditingId(item.id); setSelectedCategory(item.category); setSelectedSubcategory(item.subcategory || (item.category === 'sports' ? 'pool' : item.category === 'services' ? 'vehicle' : '')); setName(item.name)
    setBenefitType(item.benefit_type); setDescription(item.description)
    setDiscountPercent(item.discount_percent === null ? '' : String(item.discount_percent))
    setInstallmentTerms(item.installment_terms || ''); setOfferDetails(item.offer_details || '')
    setAddress(item.address || ''); setCity(item.city || ''); setPhone(item.phone || '')
    setWebsiteUrl(item.website_url || ''); setUsageInstructions(item.usage_instructions || '')
    setStartsAt(dateInput(item.starts_at)); setEndsAt(dateInput(item.ends_at))
    setStatus(item.status); setImage(null); setError('')
    setNotice('در حال ویرایش خدمت رفاهی انتخاب‌شده هستید.')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelEdit = () => { resetForm(); setError(''); setNotice('') }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (benefitType === 'discount' && (!discountPercent.trim() || !Number.isFinite(Number(discountPercent)) || Number(discountPercent) < 0 || Number(discountPercent) > 100)) {
      setError('برای تخفیف درصدی، عددی بین صفر تا صد وارد کنید.'); return
    }
    if (benefitType === 'installment' && !installmentTerms.trim()) {
      setError('شرایط پرداخت اقساطی را وارد کنید.'); return
    }
    if (websiteUrl.trim() && !/^https?:\/\//i.test(websiteUrl.trim())) {
      setError('نشانی وب‌سایت باید با https:// یا http:// شروع شود.'); return
    }
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      setError('تاریخ پایان باید بعد از تاریخ شروع باشد.'); return
    }
    if (image && (!image.type.startsWith('image/') || image.size > 5 * 1024 * 1024)) {
      setError('تصویر باید JPG، PNG یا WEBP و حداکثر ۵ مگابایت باشد.'); return
    }
    setBusy(true); setError(''); setNotice('')
    let uploadedPath = ''
    try {
      const oldItem = editingId ? items.find(item => item.id === editingId) : null
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user) throw new Error('نشست کاربری معتبر نیست؛ دوباره وارد شوید.')
      let imagePath = oldItem?.image_path || null
      if (image) {
        const safeName = image.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-70)
        uploadedPath = 'welfare/' + user.id + '/' + Date.now() + '-' + safeName
        const { error: uploadError } = await supabase.storage.from(bucket).upload(uploadedPath, image, { contentType: image.type, upsert: false })
        if (uploadError) throw uploadError
        imagePath = uploadedPath
      }
      const now = new Date().toISOString()
      const payload = {
        name: name.trim(), category: selectedCategory, subcategory: selectedSubcategory || null, benefit_type: benefitType,
        description: description.trim(),
        discount_percent: benefitType === 'discount' ? Number(discountPercent) : null,
        installment_terms: benefitType === 'installment' ? installmentTerms.trim() : null,
        offer_details: offerDetails.trim() || null, address: address.trim() || null,
        city: city.trim() || null, phone: phone.trim() || null,
        website_url: websiteUrl.trim() || null, usage_instructions: usageInstructions.trim() || null,
        starts_at: dateIso(startsAt), ends_at: dateIso(endsAt),
        status, published_at: status === 'published' ? (oldItem?.published_at || now) : null,
        image_path: imagePath, updated_at: now,
      }
      if (editingId) {
        const { error: updateError } = await supabase.from('welfare_partners').update(payload).eq('id', editingId)
        if (updateError) throw updateError
        if (uploadedPath && oldItem?.image_path) await supabase.storage.from(bucket).remove([oldItem.image_path])
        setNotice('تغییرات خدمت رفاهی ذخیره شد.')
      } else {
        const { error: insertError } = await supabase.from('welfare_partners').insert({ ...payload, created_by: user.id })
        if (insertError) throw insertError
        setNotice(status === 'published' ? 'خدمت رفاهی منتشر شد و برای کارکنان قابل مشاهده است.' : 'خدمت رفاهی ذخیره شد.')
      }
      resetForm()
      await load()
    } catch (e) {
      if (uploadedPath) await supabase.storage.from(bucket).remove([uploadedPath])
      setError(e instanceof Error ? e.message : 'ذخیره خدمت رفاهی انجام نشد.')
    } finally { setBusy(false) }
  }

  const remove = async (item: WelfarePartner) => {
    if (!supabase || !window.confirm('این خدمت رفاهی حذف شود؟')) return
    setBusy(true); setError(''); setNotice('')
    const { error: deleteError } = await supabase.from('welfare_partners').delete().eq('id', item.id)
    if (deleteError) setError('حذف خدمت رفاهی انجام نشد: ' + deleteError.message)
    else {
      if (item.image_path) await supabase.storage.from(bucket).remove([item.image_path])
      if (editingId === item.id) resetForm()
      setItems(old => old.filter(x => x.id !== item.id))
      setNotice('خدمت رفاهی حذف شد.')
    }
    setBusy(false)
  }

  return <div className={manage ? 'welfare-manager-content' : 'welfare-contract-list'} dir="rtl">
    {manage && <form className="welfare-contract-form" onSubmit={save}>
      <h3><FileText size={19}/> {editingId ? 'ویرایش خدمت رفاهی' : 'ثبت مرکز یا خدمت رفاهی جدید'}</h3>
      <label>دسته‌بندی</label>
      <select value={selectedCategory} onChange={e => { const value = e.target.value; setSelectedCategory(value); setSelectedSubcategory(value === 'sports' ? 'pool' : value === 'services' ? 'vehicle' : '') }}>{categories.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
      {subcategories[selectedCategory] && <><label>زیر‌دسته</label><select value={selectedSubcategory} onChange={e => setSelectedSubcategory(e.target.value)}>{subcategories[selectedCategory].map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select></>}
      <label>نام مرکز یا مجموعه</label>
      <input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={160} placeholder="مثلاً استخر یا فروشگاه طرف قرارداد"/>
      <label>نوع مزیت</label>
      <select value={benefitType} onChange={e => setBenefitType(e.target.value as WelfarePartner['benefit_type'])}>{benefitTypes.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
      {benefitType === 'discount' && <><label><Percent size={15}/> میزان تخفیف (درصد)</label><input type="number" min="0" max="100" step="0.01" value={discountPercent} onChange={e => setDiscountPercent(e.target.value)} required placeholder="مثلاً ۳۰"/></>}
      {benefitType === 'installment' && <><label>شرایط پرداخت اقساطی</label><textarea rows={3} value={installmentTerms} onChange={e => setInstallmentTerms(e.target.value)} required maxLength={1000}/></>}
      <label>توضیحات و معرفی خدمت</label>
      <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} required minLength={5} maxLength={3000} placeholder="توضیحات کامل مرکز یا خدمت را بنویسید..."/>
      <label>جزئیات پیشنهاد ویژه (اختیاری)</label><textarea rows={2} value={offerDetails} onChange={e => setOfferDetails(e.target.value)} maxLength={1500}/>
      <label>نحوه استفاده و شرایط مراجعه</label><textarea rows={3} value={usageInstructions} onChange={e => setUsageInstructions(e.target.value)} maxLength={1500}/>
      <div className="welfare-form-grid">
        <div><label><MapPin size={15}/> شهر</label><input value={city} onChange={e => setCity(e.target.value)} maxLength={100}/></div>
        <div><label>نشانی</label><input value={address} onChange={e => setAddress(e.target.value)} maxLength={500}/></div>
        <div><label><Phone size={15}/> تلفن</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={40}/></div>
        <div><label><Globe size={15}/> وب‌سایت</label><input type="url" dir="ltr" value={websiteUrl} onChange={e => setWebsiteUrl(e.target.value)} placeholder="https://example.com"/></div>
        <div><label><CalendarDays size={15}/> شروع اعتبار</label><input type="date" value={startsAt} onChange={e => setStartsAt(e.target.value)}/></div>
        <div><label>پایان اعتبار</label><input type="date" value={endsAt} onChange={e => setEndsAt(e.target.value)}/></div>
      </div>
      <label>تصویر مرکز یا خدمت</label>
      <label className="welfare-image-picker"><ImagePlus size={24}/><span>{image ? image.name : 'برای انتخاب تصویر لمس کنید'}</span><small>JPG، PNG یا WEBP · حداکثر ۵ مگابایت</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setImage(e.target.files?.[0] || null)}/></label>
      {image && <small className="welfare-selected-image">تصویر انتخاب‌شده: {image.name}</small>}
      <label>وضعیت انتشار</label>
      <select value={status} onChange={e => setStatus(e.target.value as WelfarePartner['status'])}><option value="published">انتشار برای کارکنان</option><option value="draft">ذخیره پیش‌نویس</option><option value="archived">بایگانی</option></select>
      <button type="submit" disabled={busy}><Upload size={17}/>{busy ? 'در حال ذخیره…' : editingId ? 'ذخیره تغییرات' : 'ثبت خدمت رفاهی'}</button>
      {editingId && <button type="button" className="welfare-cancel-edit" disabled={busy} onClick={cancelEdit}>انصراف از ویرایش</button>}
      {error && <p className="welfare-form-error">{error}</p>}{notice && <p className="welfare-form-notice">{notice}</p>}
    </form>}

    {!manage && <div className="welfare-contracts-grid">
      {items.length ? items.map(item => <article className="welfare-contract-card" key={item.id}>
        {item.image_path && <img src={imageUrl(item.image_path)} alt={item.name} loading="lazy"/>}
        <div className="welfare-contract-card-body"><span className="welfare-contract-category">{categoryLabel(item.category)}</span><h4>{item.name}</h4>
          {item.benefit_type === 'discount' && item.discount_percent !== null && <strong className="welfare-discount"><Percent size={15}/>{Number(item.discount_percent).toLocaleString('fa-IR')}٪ تخفیف</strong>}
          {item.benefit_type === 'installment' && item.installment_terms && <strong className="welfare-discount">پرداخت اقساطی</strong>}
          <p>{item.description}</p>
          {item.offer_details && <p>{item.offer_details}</p>}
          {item.installment_terms && <p>{item.installment_terms}</p>}
          {item.usage_instructions && <p><b>شرایط استفاده:</b> {item.usage_instructions}</p>}
          {(item.city || item.address) && <small className="welfare-partner-location"><MapPin size={14}/>{[item.city,item.address].filter(Boolean).join(' · ')}</small>}
          {item.phone && <a className="welfare-partner-contact" href={'tel:'+item.phone}><Phone size={14}/> {item.phone}</a>}
          {item.website_url && <a className="welfare-partner-contact" href={item.website_url} target="_blank" rel="noreferrer"><Globe size={14}/> وب‌سایت مجموعه</a>}
          {item.ends_at && <small className="welfare-partner-validity">اعتبار تا {new Date(item.ends_at).toLocaleDateString('fa-IR')}</small>}
        </div>
      </article>) : <div className="welfare-empty"><span>🤝</span><strong>خدمت یا قراردادی در این دسته منتشر نشده است</strong><p>به‌زودی مراکز طرف قرارداد و جزئیات تخفیف‌ها در این قسمت قرار می‌گیرد.</p></div>}
    </div>}

    {manage && <section className="welfare-manager-contracts"><h3>خدمات و قراردادهای ثبت‌شده ({items.length})</h3>
      {!items.length ? <p>هنوز خدمتی ثبت نشده است.</p> : items.map(item => <article className="welfare-manager-contract-row" key={item.id}>
        {item.image_path ? <img src={imageUrl(item.image_path)} alt={item.name}/> : <span className="welfare-manager-no-image"><ImagePlus size={20}/></span>}
        <div><strong>{item.name}</strong><small>{categoryLabel(item.category)}{item.subcategory ? ' · '+subcategoryLabel(item.subcategory) : ''} · {statusLabels[item.status]}{item.benefit_type === 'discount' && item.discount_percent !== null ? ' · '+Number(item.discount_percent).toLocaleString('fa-IR')+'٪' : ''}</small></div>
        <button type="button" className="welfare-edit-contract" disabled={busy} onClick={() => startEdit(item)} aria-label="ویرایش خدمت">ویرایش</button>
        <button type="button" disabled={busy} onClick={() => void remove(item)} aria-label="حذف خدمت"><Trash2 size={17}/></button>
      </article>)}
    </section>}
  </div>
}
