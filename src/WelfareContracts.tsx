import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { ImagePlus, Trash2, Upload, Percent, FileText } from 'lucide-react'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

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

  const startEdit = (item: Contract) => {
    setEditingId(item.id)
    setSelectedCategory(item.category)
    setTitle(item.title)
    setDescription(item.description)
    setDiscount(item.discount_text)
    setImage(null)
    setError('')
    setNotice('در حال ویرایش قرارداد انتخاب‌شده هستید.')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setTitle(''); setDescription(''); setDiscount(''); setImage(null)
    setError(''); setNotice('')
  }

  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || (!image && !editingId)) { setError('لطفاً تصویر قرارداد را انتخاب کنید.'); return }
    if (image && (!image.type.startsWith('image/') || image.size > 5 * 1024 * 1024)) { setError('تصویر باید معتبر و حداکثر ۵ مگابایت باشد.'); return }
    setBusy(true); setError(''); setNotice('')
    let path = ''
    try {
      const oldItem = editingId ? items.find(item => item.id === editingId) : null
      let imagePath = oldItem?.image_path || ''
      if (image) {
        const ext = image.type === 'image/png' ? 'png' : image.type === 'image/webp' ? 'webp' : 'jpg'
        path = 'contracts/' + Date.now() + '-' + image.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-70) + '.' + ext
        const { error: uploadError } = await supabase.storage.from(bucket).upload(path, image, { contentType: image.type, upsert: false })
        if (uploadError) throw uploadError
        imagePath = path
      }
      if (editingId) {
        const { error: updateError } = await supabase.from('welfare_contracts').update({
          category: selectedCategory, title: title.trim(), description: description.trim(),
          discount_text: discount.trim(), image_path: imagePath,
        }).eq('id', editingId)
        if (updateError) throw updateError
        if (path && oldItem?.image_path && oldItem.image_path !== path) await supabase.storage.from(bucket).remove([oldItem.image_path])
        setNotice('تغییرات قرارداد ذخیره شد و برای کارکنان به‌روزرسانی شد.')
      } else {
        if (!imagePath) throw new Error('لطفاً تصویر قرارداد را انتخاب کنید.')
        const { error: insertError } = await supabase.from('welfare_contracts').insert({
          category: selectedCategory, title: title.trim(), description: description.trim(),
          discount_text: discount.trim(), image_path: imagePath, created_by: (await supabase.auth.getUser()).data.user?.id,
        })
        if (insertError) throw insertError
        setNotice('قرارداد با تصویر ذخیره شد و در بخش کارکنان نمایش داده می‌شود.')
      }
      setEditingId(null)
      setTitle(''); setDescription(''); setDiscount(''); setImage(null)
      await load()
    } catch (e) {
      if (path) await supabase.storage.from(bucket).remove([path])
      setError(e instanceof Error ? e.message : 'ذخیره قرارداد انجام نشد.')
    } finally { setBusy(false) }
  }

  const remove = async (item: Contract) => {
    if (!supabase || !window.confirm('این قرارداد از فهرست کارکنان حذف شود؟')) return
    setBusy(true); setError(''); setNotice('')
    const { error: deleteError } = await supabase.from('welfare_contracts').delete().eq('id', item.id)
    if (deleteError) setError('حذف قرارداد انجام نشد: ' + deleteError.message)
    else {
      await supabase.storage.from(bucket).remove([item.image_path])
      setItems(old => old.filter(x => x.id !== item.id))
      setNotice('قرارداد حذف شد.')
    }
    setBusy(false)
  }

  return <div className={manage ? 'welfare-manager-content' : 'welfare-contract-list'} dir="rtl">
    {manage && <form className="welfare-contract-form" onSubmit={add}>
      <h3><FileText size={19}/> {editingId ? 'ویرایش قرارداد' : 'ثبت قرارداد و تخفیف جدید'}</h3>
      <label>دسته‌بندی</label>
      <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>{categories.map(x => <option key={x}>{x}</option>)}</select>
      <label>نام مرکز یا مجموعه</label>
      <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="مثلاً استخر ..."/>
      <label>متن قرارداد و شرایط استفاده</label>
      <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} required placeholder="توضیحات قرارداد، شرایط استفاده و موارد مهم را بنویسید..."/>
      <label><Percent size={15}/> میزان تخفیف</label>
      <input value={discount} onChange={e => setDiscount(e.target.value)} required placeholder="مثلاً ۳۰٪ تخفیف ویژه کارکنان"/>
      <label className="welfare-upload-label"><Upload size={17}/> تصویر قرارداد / مجموعه</label>
      <label className="welfare-image-picker"><ImagePlus size={24}/><span>{image ? image.name : 'برای انتخاب تصویر لمس کنید'}</span><small>JPG، PNG یا WEBP · حداکثر ۵ مگابایت</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setImage(e.target.files?.[0] || null)}/></label>
      {image && <small className="welfare-selected-image">تصویر انتخاب‌شده: {image.name}</small>}
      <button type="submit" disabled={busy}><Upload size={17}/>{busy ? 'در حال ذخیره…' : editingId ? 'ذخیره ویرایش قرارداد' : 'ثبت و انتشار قرارداد'}</button>
      {editingId && <button type="button" className="welfare-cancel-edit" disabled={busy} onClick={cancelEdit}>انصراف از ویرایش</button>}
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
    {manage && <section className="welfare-manager-contracts"><h3>قراردادهای ثبت‌شده ({items.length})</h3>
      {!items.length ? <p>هنوز قراردادی ثبت نشده است.</p> : items.map(item => <article className="welfare-manager-contract-row" key={item.id}>
        <img src={imageUrl(item.image_path)} alt={item.title}/><div><strong>{item.title}</strong><small>{item.category} · {item.discount_text}</small></div>
        <button type="button" className="welfare-edit-contract" disabled={busy} onClick={() => startEdit(item)} aria-label="ویرایش قرارداد">ویرایش</button><button type="button" disabled={busy} onClick={() => void remove(item)} aria-label="حذف قرارداد"><Trash2 size={17}/></button>
      </article>)}
    </section>}
  </div>
}
