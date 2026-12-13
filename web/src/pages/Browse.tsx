import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { MagnifyingGlassIcon, SealCheckIcon, MapPinIcon, SparkleIcon, CalendarBlankIcon, CircleNotchIcon, PackageIcon, TrashIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CATEGORIES } from '../lib/demo'
import { addDays, daysBetween, isoDate, pkr, quote } from '../lib/format'
import type { Item } from '../lib/types'
import { CatIcon, CAT_TINT, Empty, ItemCard, Sheet } from '../components/ui'
import { useApp } from '../context/App'

export default function Browse() {
  const [params, setParams] = useSearchParams()
  const cat = Number(params.get('cat')) || 0
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Item[] | null>(null)
  const [open, setOpen] = useState<Item | null>(null)
  const [aiPick, setAiPick] = useState<{ reply: string; ids: string[] } | null>(null)

  useEffect(() => {
    let live = true
    setItems(null)
    const t = setTimeout(() => api.listItems({ category: cat || undefined, q }).then((r) => live && setItems(r)), q ? 250 : 0)
    return () => { live = false; clearTimeout(t) }
  }, [cat, q])

  useEffect(() => {
    const id = params.get('item')
    if (id) api.getItem(id).then((i) => i && setOpen(i))
  }, [params])

  const shown = useMemo(() => {
    if (!items) return null
    if (!aiPick?.ids.length) return items
    return [...items].sort((a, b) => +aiPick.ids.includes(b.id) - +aiPick.ids.includes(a.id))
  }, [items, aiPick])

  const close = useCallback(() => setOpen(null), [])

  return (
    <main className="page">
      <div className="wrap">
        <div className="page-head">
          <div>
            <p className="eyebrow">Browse</p>
            <h1>What would you like to <em>rent?</em></h1>
          </div>
          <div className="search">
            <MagnifyingGlassIcon size={18} weight="bold" />
            <input className="input" placeholder="Search drills, tents, cameras…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
          </div>
        </div>

        {api.AI_ENABLED && <Concierge onPick={setAiPick} />}

        <div className="chips" role="tablist">
          {[{ id: 0, name: 'All' }, ...CATEGORIES].map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className="chip" style={{ position: 'relative', background: 'transparent', zIndex: 0, boxShadow: 'inset 0 0 0 1.5px rgba(30,77,58,.15)', color: cat === c.id ? '#F5EFE3' : undefined }}
              onClick={() => setParams(c.id ? { cat: String(c.id) } : {})}>
              {cat === c.id && <motion.span layoutId="chip-bg" style={{ position: 'absolute', inset: 0, borderRadius: 999, background: '#1E4D3A', zIndex: -1 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              {c.id ? <CatIcon id={c.id} size={15} color={cat === c.id ? '#F5EFE3' : '#1E4D3A'} /> : null}
              {c.name}
            </button>
          ))}
        </div>

        {!shown ? (
          <div className="grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton" style={{ height: 280 }} />)}</div>
        ) : shown.length === 0 ? (
          <Empty icon={<PackageIcon size={42} weight="fill" />} title="Nothing here yet"><p className="muted">Try another search, or be the first to list one.</p></Empty>
        ) : (
          <motion.div className="grid" layout>
            <AnimatePresence mode="popLayout">
              {shown.map((it, i) => (
                <div key={it.id} style={{ position: 'relative' }}>
                  {aiPick?.ids.includes(it.id) && <span className="chip dark" style={{ position: 'absolute', zIndex: 2, top: 20, left: 20, fontSize: 12 }}><SparkleIcon size={12} weight="fill" />Pick</span>}
                  <ItemCard item={it} index={i} onOpen={setOpen} />
                </div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      <Sheet open={!!open} onClose={close} label={open?.title ?? 'Item'}>
        {open && <ItemDetail item={open} onDone={close} onDeleted={(id) => setItems((x) => x?.filter((i) => i.id !== id) ?? x)} />}
      </Sheet>
    </main>
  )
}

/* ---------- LangGraph concierge (only shown when the AI service is configured) ---------- */
function Concierge({ onPick }: { onPick: (p: { reply: string; ids: string[] } | null) => void }) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState('')
  const [thread, setThread] = useState<string>()
  const ask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!msg.trim()) return
    setBusy(true)
    try {
      const r = await api.aiConcierge(msg, thread)
      setThread(r.thread_id); setReply(r.reply); onPick({ reply: r.reply, ids: r.item_ids }); setMsg('')
    } catch (err) {
      setReply('The assistant is offline right now. ' + (err as Error).message.slice(0, 80))
    } finally { setBusy(false) }
  }
  return (
    <form onSubmit={ask} className="panel" style={{ marginBottom: 18, padding: 16, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <SparkleIcon size={22} weight="fill" color="#B88A56" />
        <input className="input" style={{ border: 0, padding: 8 }} placeholder="Ask Lendit: “Camping in Murree for 3 days, budget 5k”" value={msg} onChange={(e) => setMsg(e.target.value)} />
        <button className="btn sm" disabled={busy}>{busy ? <CircleNotchIcon size={16} className="mark-spin" style={{ animationDuration: '.8s' }} /> : 'Ask'}</button>
      </div>
      <AnimatePresence>{reply && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ whiteSpace: 'pre-wrap' }}>{reply}</motion.p>}</AnimatePresence>
    </form>
  )
}

/* ---------- item detail + booking ---------- */
function ItemDetail({ item, onDone, onDeleted }: { item: Item; onDone: () => void; onDeleted?: (id: string) => void }) {
  const { user, profile, toast } = useApp()
  const nav = useNavigate()
  const today = new Date()
  const [start, setStart] = useState(isoDate(addDays(today, 1)))
  const [end, setEnd] = useState(isoDate(addDays(today, 2)))
  const [busy, setBusy] = useState(false)
  const days = daysBetween(start, end)
  const q = quote(item.price_per_day, item.deposit, days)
  const mine = user && item.owner_id === user.id

  const book = async () => {
    if (!user) return nav('/signin?next=/browse')
    if (profile?.kyc_status !== 'verified') return nav('/verify')
    if (end < start) return toast('End date must be after start date', true)
    setBusy(true)
    try {
      await api.createBooking(item, start, end)
      toast('Request sent to the lender')
      onDone(); nav('/rentals')
    } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <div>
      <motion.div layoutId={`tile-${item.id}`} className="icard-tile" style={{ background: CAT_TINT[(item.category_id - 1) % 4], borderRadius: 24, aspectRatio: '16/10', marginTop: 34 }}>
        {item.photos[0] ? <img src={item.photos[0]} alt={item.title} /> : <CatIcon id={item.category_id} size={80} />}
      </motion.div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.05 } } }}>
        {[
          <h2 key="t" style={{ fontSize: 40, margin: '20px 0 6px' }}>{item.title}</h2>,
          <p key="m" className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><MapPinIcon size={16} weight="fill" />Pickup {item.area} · {CATEGORIES[item.category_id - 1]?.name}</p>,
          <p key="d" style={{ margin: '14px 0' }}>{item.description}</p>,
          <div key="o" className="row"><span>Lender</span><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>NUST student{item.owner_verified && <span className="vchip"><SealCheckIcon size={13} weight="fill" />ID verified</span>}</span></div>,
          <div key="p" className="row"><span>Price per day</span><b>{pkr(item.price_per_day)}</b></div>,
          <div key="r" className="row"><span>Refundable deposit</span><b>{pkr(item.deposit)}</b></div>,
        ].map((el, i) => <motion.div key={i} variants={{ h: { opacity: 0, y: 14 }, s: { opacity: 1, y: 0 } }}>{el}</motion.div>)}
      </motion.div>

      {!mine && (
        <div style={{ marginTop: 22 }}>
          <p style={{ fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}><CalendarBlankIcon size={18} weight="fill" />Pick your dates</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field"><label htmlFor="d1">From</label><input id="d1" className="input" type="date" min={isoDate(today)} value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value) }} /></div>
            <div className="field"><label htmlFor="d2">To</label><input id="d2" className="input" type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          <div className="chips">{[1, 2, 3, 7].map((n) => (
            <button key={n} className={`chip ${days === n ? 'dark' : ''}`} onClick={() => setEnd(isoDate(addDays(new Date(start), n - 1)))}>{n} day{n > 1 ? 's' : ''}</button>
          ))}</div>
          <div className="row"><span>Rental ({days} × {pkr(item.price_per_day)})</span><span>{pkr(q.rent)}</span></div>
          <div className="row"><span>Refundable deposit</span><span>{pkr(q.deposit)}</span></div>
          <div className="row"><span>Lendit service fee (10%)</span><span>{pkr(q.fee)}</span></div>
          <motion.div className="row total" key={q.total} initial={{ scale: 0.97 }} animate={{ scale: 1 }}><span>Total at pickup</span><span>{pkr(q.total)}</span></motion.div>
          <button className="btn block" style={{ marginTop: 12 }} onClick={book} disabled={busy || item.id.startsWith('demo-') && !api.DEMO}>
            {busy ? <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} /> : <SealCheckIcon size={18} weight="fill" />}
            {!user ? 'Sign in to rent' : profile?.kyc_status !== 'verified' ? 'Verify ID to rent' : 'Request booking'}
          </button>
          <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>The lender confirms first. Their name and number are shared with you once they accept. You pay at pickup; the deposit comes back after return.</p>
        </div>
      )}
      {mine && (
        <div style={{ marginTop: 20, display: 'grid', gap: 10 }}>
          <p className="chip" style={{ justifySelf: 'start' }}>This is your listing</p>
          <button className="btn ghost block" disabled={busy} onClick={async () => {
            if (!confirm(`Delete “${item.title}”? This can’t be undone.`)) return
            setBusy(true)
            try { await api.deleteItem(item); toast('Listing deleted'); onDone(); onDeleted?.(item.id) } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) }
          }}>
            <TrashIcon size={18} weight="fill" />Delete listing
          </button>
        </div>
      )}
    </div>
  )
}
