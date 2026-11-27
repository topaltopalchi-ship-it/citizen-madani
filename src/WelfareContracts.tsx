import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { ImagePlus, Trash2, Upload, Percent, FileText, Pencil, X, Save } from 'lucide-react'

type Contract = {
  id: string
  category: string
  title: string
  description: string
  discount_text: string
  image_path: string
  created_at: string
}

const categories = ['استخر و تفریح','باشگاه ورزشی','فروشگاه‌ها','سلامت و دندان‌پزشکی','رستوران و کافی‌شاپ','سفر و اقامت','آموزش','خدمات خودرو','خدمات خانواده']
const bucket = 'welfare-contracts'

export default function WelfareContracts({ category, manage = false }: { category?: string | null; manage?: boolean }) {
  const [items, setItems] = useState<Contract[]>([])
  const [selectedCategory, setSelectedCategory] = useState(category || categories[0])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [discount, setDiscount] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [editing, setEditing] = useState<Contract | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    let query = supabase.from('welfare_contracts').select('id,category,title,description,discount_text,image_path,created_at').order('created_at', { ascending: false })
    if (!manage && category) query = query.eq('category', category)
    const { data, error: loadError } = await query
    if (loadError) setError('دریافت قراردادها انجام نشد: ' + loadError.message)
    else setItems((data || []) as Contract[])
  }, [category, manage])

  useEffect(() => { void load() }, [load])

  const imageUrl = (path: string) => supabase?.storage.from(bucket).getPublicUrl(path).data.publicUrl || ''

  const resetForm = () => {
    setEditing(null); setTitle(''); setDescription(''); setDiscount(''); setImage(null)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (!title.trim() || !description.trim() || !discount.trim()) {
      setError('نام مرکز، توضیحات و میزان تخفیف را کامل وارد کنید.')
      return
    }
    if (!editing && !image) { setError('لطفاً تصویر فروشگاه یا مرکز را انتخاب کنید.'); return }
    if (image && (!image.type.startsWith('image/') || image.size > 5 * 1024 * 1024)) {
      setError('تصویر باید معتبر و حداکثر ۵ مگابایت باشد.')
      return
    }
    setBusy(true); setError(''); setNotice('')
    let uploadedPath = ''
    try {
      let nextImagePath = editing?.image_path || ''
      if (image) {
        const ext = image.type === 'image/png' ? 'png' : image.type === 'image/webp' ? 'webp' : 'jpg'
        uploadedPath = 'contracts/' + crypto.randomUUID() + '.' + ext
        const { error: uploadError } = await supabase.storage.from(bucket).upload(uploadedPath, image, { contentType: image.type, upsert: false })
        if (uploadError) throw uploadError
        nextImagePath = uploadedPath
      }
      const values = {
        category: selectedCategory,
        title: title.trim(),
        description: description.trim(),
        discount_text: discount.trim(),
        image_path: nextImagePath,
      }
      const result = editing
        ? await supabase.from('welfare_contracts').update(values).eq('id', editing.id)
        : await supabase.from('welfare_contracts').insert({ ...values, created_by: (await supabase.auth.getUser()).data.user?.id })
      if (result.error) throw result.error
      if (editing && uploadedPath && editing.image_path) await supabase.storage.from(bucket).remove([editing.image_path])
      resetForm()
      setNotice(editing ? 'اطلاعات قرارداد ویرایش شد و برای کارکنان به‌روزرسانی شد.' : 'قرارداد با تصویر ثبت و برای کارکنان منتشر شد.')
      await load()
    } catch (e) {
      if (uploadedPath) await supabase.storage.from(bucket).remove([uploadedPath])
      setError(e instanceof Error ? e.message : 'ذخیره قرارداد انجام نشد.')
    } finally { setBusy(false) }
  }

  const startEdit = (item: Contract) => {
    setEditing(item); setSelectedCategory(item.category); setTitle(item.title)
    setDescription(item.description); setDiscount(item.discount_text); setImage(null)
    setError(''); setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remove = async (item: Contract) => {
    if (!supabase || !window.confirm('این قرارداد از فهرست کارکنان حذف شود؟')) return
    setBusy(true); setError(''); setNotice('')
    const { error: deleteError } = await supabase.from('welfare_contracts').delete().eq('id', item.id)
    if (deleteError) setError('حذف قرارداد انجام نشد: ' + deleteError.message)
    else {
      await supabase.storage.from(bucket).remove([item.image_path])
      setItems(old => old.filter(x => x.id !== item.id))
      if (editing?.id === item.id) resetForm()
      setNotice('قرارداد از فهرست کارکنان حذف شد.')
    }
    setBusy(false)
  }

  return <div className={manage ? 'welfare-manager-content' : 'welfare-contract-list'} dir="rtl">
    {manage && <form className="welfare-contract-form" onSubmit={save}>
      <h3><FileText size={19}/> {editing ? 'ویرایش قرارداد مرکز طرف قرارداد' : 'ثبت قرارداد و تخفیف جدید'}</h3>
      <label>نوع مرکز / دسته‌بندی</label>
      <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>{categories.map(x => <option key={x}>{x}</option>)}</select>
      <label>نام فروشگاه یا مرکز</label>
      <input value={title} onChange={e => setTitle(e.target.value)} required maxLength={120} placeholder="مثلاً نام فروشگاه یا استخر"/>
      <label>توضیحات قرارداد و شرایط استفاده برای کارکنان</label>
      <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} required maxLength={3000} placeholder="نشانی، شرایط استفاده، مدت اعتبار و جزئیات قرارداد را بنویسید..."/>
      <label><Percent size={15}/> میزان تخفیف ویژه کارکنان</label>
      <input value={discount} onChange={e => setDiscount(e.target.value)} required maxLength={120} placeholder="مثلاً ۳۰٪ تخفیف ویژه کارکنان"/>
      <label className="welfare-upload-label"><Upload size={17}/> تصویر فروشگاه یا مرکز</label>
      {editing && !image && <img className="welfare-edit-image-preview" src={imageUrl(editing.image_path)} alt="تصویر فعلی مرکز"/>}
      <label className="welfare-image-picker"><ImagePlus size={24}/><span>{image ? image.name : editing ? 'برای تغییر تصویر لمس کنید (اختیاری)' : 'برای انتخاب تصویر لمس کنید'}</span><small>JPG، PNG یا WEBP · حداکثر ۵ مگابایت</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setImage(e.target.files?.[0] || null)}/></label>
      {image && <small className="welfare-selected-image">تصویر انتخاب‌شده: {image.name}</small>}
      <button type="submit" disabled={busy}><Save size={17}/>{busy ? 'در حال ذخیره…' : editing ? 'ذخیره ویرایش و انتشار' : 'ثبت و نمایش برای کارکنان'}</button>
      {editing && <button type="button" className="welfare-cancel-edit" disabled={busy} onClick={resetForm}><X size={17}/> انصراف از ویرایش</button>}
      {error && <p className="welfare-form-error">{error}</p>}{notice && <p className="welfare-form-notice">{notice}</p>}
    </form>}
    {!manage && <div className="welfare-contracts-grid">
      {items.length ? items.map(item => <article className="welfare-contract-card" key={item.id}>
        <img src={imageUrl(item.image_path)} alt={item.title}/>
        <div className="welfare-contract-card-body"><span className="welfare-contract-category">{item.category}</span><h4>{item.title}</h4>
          {item.discount_text && <strong className="welfare-discount"><Percent size={15}/>{item.discount_text}</strong>}
          <p>{item.description}</p>
        </div>
      </article>) : <div className="welfare-empty"><span>🤝</span><strong>قراردادی برای این دسته ثبت نشده است</strong><p>به‌زودی تصاویر مراکز طرف قرارداد و جزئیات تخفیف‌ها در این قسمت قرار می‌گیرد.</p></div>}
    </div>}
    {manage && <section className="welfare-manager-contracts"><h3>مراکز و قراردادهای ثبت‌شده ({items.length})</h3>
      {!items.length ? <p>هنوز قراردادی ثبت نشده است.</p> : items.map(item => <article className="welfare-manager-contract-row" key={item.id}>
        <img src={imageUrl(item.image_path)} alt={item.title}/><div><strong>{item.title}</strong><small>{item.category} · {item.discount_text}</small><p>{item.description}</p></div>
        <button type="button" className="welfare-edit-contract" disabled={busy} onClick={() => startEdit(item)} aria-label="ویرایش قرارداد"><Pencil size={17}/></button>
        <button type="button" disabled={busy} onClick={() => void remove(item)} aria-label="حذف قرارداد"><Trash2 size={17}/></button>
      </article>)}
    </section>}
  </div>
}
