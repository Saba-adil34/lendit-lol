import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { SparkleIcon, CameraPlusIcon, CircleNotchIcon, XIcon, PlusCircleIcon, IdentificationCardIcon, WarningCircleIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CATEGORIES } from '../lib/demo'
import type { CategorySlug } from '../lib/types'
import { Empty } from '../components/ui'
import { useApp } from '../context/App'

export default function ListItem() {
  const { user, profile, toast } = useApp()
  const nav = useNavigate()
  const [files, setFiles] = useState<File[]>([])
  const [f, setF] = useState({ title: '', description: '', category_id: 1, price_per_day: 300, deposit: 1500, area: '' })
  const [thread, setThread] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  const [warn, setWarn] = useState<string[]>([])
  const [busy, setBusy] = useState<'' | 'ai' | 'save'>('')

  if (!user || profile?.kyc_status !== 'verified') {
    return <main className="page"><div className="wrap"><Empty icon={<IdentificationCardIcon size={42} weight="fill" />} title="Verify first">
      <p className="muted">Listing needs a verified ID, so renters know you’re real.</p>
      <Link className="btn" to={user ? '/verify' : '/signin?next=/verify'}>{user ? 'Start verification' : 'Sign in'}</Link>
    </Empty></div></main>
  }

  const add = (list: FileList | null) => setFiles((x) => [...x, ...Array.from(list ?? [])].filter((y) => y.type.startsWith('image/')).slice(0, 6))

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
    if (f.title.trim().length < 3 || !f.area.trim()) return toast('Add a title and pickup area', true)
    if (!files.length) return toast('Add at least one photo', true)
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
      await api.createItem(data, files)
      toast('Listed! Your item is live.')
      nav('/browse')
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }

  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 760 }}>
        <div className="page-head"><div><p className="eyebrow">Earn from idle things</p><h1>List an <em>item</em></h1></div></div>
        <form className="panel" onSubmit={publish}>
          <p style={{ fontWeight: 600, marginBottom: 10 }}>Photos</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10, marginBottom: 18 }}>
            <AnimatePresence>
              {files.map((file, i) => (
                <motion.div key={file.name + i} layout initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} style={{ position: 'relative', aspectRatio: '1', borderRadius: 16, overflow: 'hidden' }}>
                  <img src={URL.createObjectURL(file)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <button type="button" aria-label="Remove photo" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, borderRadius: '50%', background: '#fffd', display: 'grid', placeItems: 'center' }}><XIcon size={14} weight="bold" /></button>
                </motion.div>
              ))}
            </AnimatePresence>
            {files.length < 6 && (
              <motion.label layout whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} style={{ aspectRatio: '1', borderRadius: 16, border: '2px dashed rgba(30,77,58,.25)', display: 'grid', placeItems: 'center', cursor: 'pointer', textAlign: 'center', fontSize: 14 }}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }}>
                <span style={{ display: 'grid', placeItems: 'center', gap: 4 }}><CameraPlusIcon size={28} weight="fill" />Add</span>
                <input type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
              </motion.label>
            )}
          </div>

          {api.AI_ENABLED && (
            <motion.button type="button" className="btn sage block" style={{ marginBottom: 18 }} onClick={aiFill} disabled={!!busy} whileTap={{ scale: 0.97 }}>
              {busy === 'ai' ? <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} /> : <SparkleIcon size={18} weight="fill" />}
              {busy === 'ai' ? 'Looking at your photos…' : 'Fill it in with AI'}
            </motion.button>
          )}
          <AnimatePresence>{why && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="chip" style={{ whiteSpace: 'normal', borderRadius: 14, marginBottom: 16, display: 'flex', alignItems: 'flex-start' }}>
              <SparkleIcon size={16} weight="fill" style={{ flex: 'none', marginTop: 3 }} />{why} Review and edit anything before publishing.
            </motion.p>
          )}</AnimatePresence>

          <div className="field"><label htmlFor="t">Title</label><input id="t" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Cordless drill" /></div>
          <div className="field"><label htmlFor="ds">Description</label><textarea id="ds" className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Condition, what’s included, pickup notes" /></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field"><label htmlFor="c">Category</label>
              <select id="c" className="input" value={f.category_id} onChange={(e) => setF({ ...f, category_id: +e.target.value })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="ar">Pickup area</label><input id="ar" className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="F-7" /></div>
            <div className="field"><label htmlFor="pr">Price per day (Rs)</label><input id="pr" className="input" type="number" min={50} value={f.price_per_day} onChange={(e) => setF({ ...f, price_per_day: +e.target.value })} /></div>
            <div className="field"><label htmlFor="dp">Deposit (20–30% of value)</label><input id="dp" className="input" type="number" min={0} value={f.deposit} onChange={(e) => setF({ ...f, deposit: +e.target.value })} /></div>
          </div>
          <AnimatePresence>{warn.length > 0 && (
            <motion.ul initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} style={{ listStyle: 'none', padding: 14, borderRadius: 14, background: '#f6e3d2', margin: '0 0 14px', display: 'grid', gap: 6 }}>
              {warn.map((w) => <li key={w} style={{ display: 'flex', gap: 8 }}><WarningCircleIcon size={18} weight="fill" style={{ flex: 'none' }} />{w}</li>)}
              <li className="muted" style={{ fontSize: 14 }}>Fix these, or press Publish again to list anyway.</li>
            </motion.ul>
          )}</AnimatePresence>
          <button className="btn block" disabled={!!busy}>{busy === 'save' ? <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} /> : <PlusCircleIcon size={18} weight="fill" />}Publish listing</button>
        </form>
      </div>
    </main>
  )
}
