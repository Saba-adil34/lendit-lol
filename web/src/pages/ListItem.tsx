import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { SparkleIcon, CameraPlusIcon, XIcon, PlusCircleIcon, IdentificationCardIcon, WarningCircleIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CATEGORIES } from '../lib/demo'
import type { CategorySlug } from '../lib/types'
import { Empty, Spinner } from '../components/ui'
import { MAX_IMAGE_BYTES } from '../lib/format'
import { useObjectUrl } from '../lib/useObjectUrl'
import { useApp } from '../context/App'

function Thumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = useObjectUrl(file)
  return (
    <motion.div layout initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="thumb">
      {url && <img src={url} alt={file.name} />}
      <button type="button" aria-label={`Remove ${file.name}`} onClick={onRemove} className="thumb-x"><XIcon size={14} weight="bold" /></button>
    </motion.div>
  )
}

type Errors = Partial<Record<'photos' | 'title' | 'area' | 'price' | 'deposit', string>>

export default function ListItem() {
  const { user, profile, toast } = useApp()
  const nav = useNavigate()
  const [files, setFiles] = useState<File[]>([])
  const [f, setF] = useState({ title: '', description: '', category_id: 1, price_per_day: 300, deposit: 1500, area: '' })
  const [thread, setThread] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  const [warn, setWarn] = useState<string[]>([])
  const [busy, setBusy] = useState<'' | 'ai' | 'save'>('')
  const [errs, setErrs] = useState<Errors>({})

  if (!user || profile?.kyc_status !== 'verified') {
    return <main className="page"><div className="wrap"><Empty icon={<IdentificationCardIcon size={42} weight="fill" />} title="Verify first">
      <p className="muted">Listing needs a verified ID, so renters know you’re real.</p>
      <Link className="btn" to={user ? '/verify' : '/signin?next=/verify'}>{user ? 'Start verification' : 'Sign in'}</Link>
    </Empty></div></main>
  }

  const add = (list: FileList | null) => {
    const picked = Array.from(list ?? [])
    const ok = picked.filter((y) => y.type.startsWith('image/') && y.size <= MAX_IMAGE_BYTES)
    if (ok.length < picked.length) toast('Some files were skipped: photos only, up to 8 MB each', true)
    setFiles((x) => [...x, ...ok].slice(0, 6))
    setErrs((e) => ({ ...e, photos: undefined }))
  }

  const validate = (): Errors => {
    const e: Errors = {}
    if (!files.length) e.photos = 'Add at least one photo.'
    if (f.title.trim().length < 3) e.title = 'Give it a short, clear title (3+ characters).'
    if (!f.area.trim()) e.area = 'Where can renters pick it up?'
    if (!Number.isFinite(f.price_per_day) || f.price_per_day < 50) e.price = 'At least Rs 50 per day.'
    if (!Number.isFinite(f.deposit) || f.deposit < 0) e.deposit = 'Deposit can’t be negative.'
    return e
  }
  const num = (v: string) => (v === '' ? NaN : Math.round(Number(v)))

  // LangGraph step 1: photos → vision + comparable pricing → pauses for your review
  const aiFill = async () => {
    if (!files.length) return toast('Add at least one photo first', true)
    setBusy('ai')
    try {
      const { thread_id, draft } = await api.aiDraftListing(files, f.title)
      setThread(thread_id)
      setF((x) => ({ ...x, title: draft.title, description: draft.description, price_per_day: draft.price_per_day, deposit: draft.deposit, category_id: CATEGORIES.find((c) => c.slug === (draft.category as CategorySlug))?.id ?? x.category_id }))
      setWhy(draft.reasoning)
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }

  const publish = async (e: React.FormEvent) => {
    e.preventDefault()
    const e2 = validate()
    setErrs(e2)
    if (Object.keys(e2).length) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return toast('Fix the highlighted fields', true)
    }
    setBusy('save')
    try {
      let data = { ...f }
      // LangGraph step 2: resume the paused graph with your edits → validation node
      if (thread) {
        const cat = CATEGORIES.find((c) => c.id === f.category_id)!.slug
        const { listing, warnings } = await api.aiApproveListing(thread, { ...f, category: cat })
        setThread(null) // graph run is finished; a second click publishes whatever is in the form
        data = { ...data, title: listing.title, description: listing.description, price_per_day: listing.price_per_day, deposit: listing.deposit }
        setF(data)
        if (warnings.length) { setWarn(warnings); setBusy(''); return }
      }
      await api.createItem({ ...data, title: data.title.trim(), area: data.area.trim(), description: data.description.trim() }, files)
      toast('Listed! Your item is live.')
      nav('/browse')
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }

  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 760 }}>
        <div className="page-head"><div><p className="eyebrow">Earn from idle things</p><h1>List an <em>item</em></h1></div></div>
        <form className="panel" onSubmit={publish} noValidate>
          <p className="label-h">Photos <span className="muted">· up to 6, first one is the cover</span></p>
          <div className={`thumbs-grid ${errs.photos ? 'bad' : ''}`}>
            <AnimatePresence>
              {files.map((file, i) => (
                <Thumb key={file.name + file.size + i} file={file} onRemove={() => setFiles((x) => x.filter((_, j) => j !== i))} />
              ))}
            </AnimatePresence>
            {files.length < 6 && (
              <motion.label layout whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} style={{ aspectRatio: '1', borderRadius: 16, border: '2px dashed rgba(30,77,58,.25)', display: 'grid', placeItems: 'center', cursor: 'pointer', textAlign: 'center', fontSize: 14 }}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }}>
                <span style={{ display: 'grid', placeItems: 'center', gap: 4 }}><CameraPlusIcon size={28} weight="fill" />Add photos</span>
                <input type="file" accept="image/*" multiple hidden aria-invalid={!!errs.photos} onChange={(e) => { add(e.target.files); e.target.value = '' }} />
              </motion.label>
            )}
          </div>

          {errs.photos && <p className="err" role="alert" style={{ marginTop: -8, marginBottom: 12 }}>{errs.photos}</p>}
          {api.AI_ENABLED && (
            <motion.button type="button" className="btn sage block" style={{ marginBottom: 18 }} onClick={aiFill} disabled={!!busy} whileTap={{ scale: 0.97 }}>
              {busy === 'ai' ? <Spinner /> : <SparkleIcon size={18} weight="fill" />}
              {busy === 'ai' ? 'Looking at your photos…' : 'Fill it in with AI'}
            </motion.button>
          )}
          <AnimatePresence>{why && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="chip" style={{ whiteSpace: 'normal', borderRadius: 14, marginBottom: 16, display: 'flex', alignItems: 'flex-start' }}>
              <SparkleIcon size={16} weight="fill" style={{ flex: 'none', marginTop: 3 }} />{why} Review and edit anything before publishing.
            </motion.p>
          )}</AnimatePresence>

          <div className="field"><label htmlFor="t">Title</label><input id="t" className="input" maxLength={80} aria-invalid={!!errs.title} aria-describedby="t-e" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Cordless drill" /><span id="t-e" className="err">{errs.title}</span></div>
          <div className="field"><label htmlFor="ds">Description</label><textarea id="ds" className="input" maxLength={1200} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Condition, what’s included, pickup notes" /></div>
          <div className="two">
            <div className="field"><label htmlFor="c">Category</label>
              <select id="c" className="input" value={f.category_id} onChange={(e) => setF({ ...f, category_id: +e.target.value })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="ar">Pickup area</label><input id="ar" className="input" maxLength={60} aria-invalid={!!errs.area} aria-describedby="ar-e" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="NUST H-12, F-7…" /><span id="ar-e" className="err">{errs.area}</span></div>
            <div className="field"><label htmlFor="pr">Price per day (Rs)</label><input id="pr" className="input" type="number" inputMode="numeric" min={50} step={10} aria-invalid={!!errs.price} aria-describedby="pr-e" value={Number.isFinite(f.price_per_day) ? f.price_per_day : ''} onChange={(e) => setF({ ...f, price_per_day: num(e.target.value) })} /><span id="pr-e" className="err">{errs.price}</span></div>
            <div className="field"><label htmlFor="dp">Deposit (20–30% of value)</label><input id="dp" className="input" type="number" inputMode="numeric" min={0} step={100} aria-invalid={!!errs.deposit} aria-describedby="dp-e" value={Number.isFinite(f.deposit) ? f.deposit : ''} onChange={(e) => setF({ ...f, deposit: num(e.target.value) })} /><span id="dp-e" className="err">{errs.deposit}</span></div>
          </div>
          <AnimatePresence>{warn.length > 0 && (
            <motion.ul initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} style={{ listStyle: 'none', padding: 14, borderRadius: 14, background: '#f6e3d2', margin: '0 0 14px', display: 'grid', gap: 6 }}>
              {warn.map((w) => <li key={w} style={{ display: 'flex', gap: 8 }}><WarningCircleIcon size={18} weight="fill" style={{ flex: 'none' }} />{w}</li>)}
              <li className="muted" style={{ fontSize: 14 }}>Fix these, or press Publish again to list anyway.</li>
            </motion.ul>
          )}</AnimatePresence>
          <button className="btn block" disabled={!!busy}>{busy === 'save' ? <Spinner /> : <PlusCircleIcon size={18} weight="fill" />}{busy === 'save' ? 'Publishing…' : 'Publish listing'}</button>
          <p className="muted fine" style={{ textAlign: 'center' }}>Your listing goes live right away. Renters see your name and number only after you accept their request.</p>
        </form>
      </div>
    </main>
  )
}
