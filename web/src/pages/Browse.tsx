import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { MagnifyingGlassIcon, SealCheckIcon, MapPinIcon, SparkleIcon, CalendarBlankIcon, PackageIcon, TrashIcon, XIcon, InfoIcon, ShareNetworkIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CATEGORIES } from '../lib/demo'
import { addDays, daysBetween, isoDate, isSample, parseDate, pkr, quote } from '../lib/format'
import type { Item } from '../lib/types'
import { CardSkeleton, CatIcon, CAT_TINT, Empty, ErrorState, ItemCard, Sheet, Spinner } from '../components/ui'
import { useApp } from '../context/App'

type Sort = 'new' | 'low' | 'high'

export default function Browse() {
  const [params, setParams] = useSearchParams()
  const cat = Number(params.get('cat')) || 0
  const itemId = params.get('item')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('new')
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Item | null>(null)
  const [aiPick, setAiPick] = useState<{ reply: string; ids: string[] } | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      setItems(null); setError('')
      api.listItems({ category: cat || undefined, q })
        .then((r) => live && setItems(r))
        .catch((e) => live && setError((e as Error).message))
    }, q ? 250 : 0)
    return () => { live = false; clearTimeout(t) }
  }, [cat, q, nonce])

  // ?item=<id> deep link → open that item (and keep the URL in sync so it can be shared)
  useEffect(() => {
    if (!itemId) { setOpen(null); return }
    if (open?.id === itemId) return
    let live = true
    api.getItem(itemId).then((i) => {
      if (!live) return
      if (i) setOpen(i)
      else setParams((p) => { p.delete('item'); return p }, { replace: true })
    }).catch(() => {})
    return () => { live = false }
  }, [itemId]) // eslint-disable-line react-hooks/exhaustive-deps

  const openItem = useCallback((i: Item) => {
    setOpen(i)
    setParams((p) => { p.set('item', i.id); return p }, { replace: true })
  }, [setParams])
  const close = useCallback(() => {
    setOpen(null)
    setParams((p) => { p.delete('item'); return p }, { replace: true })
  }, [setParams])
  const pickCat = (id: number) => setParams((p) => { if (id) p.set('cat', String(id)); else p.delete('cat'); p.delete('item'); return p })

  const shown = useMemo(() => {
    if (!items) return null
    const list = [...items]
    if (sort === 'low') list.sort((a, b) => a.price_per_day - b.price_per_day)
    if (sort === 'high') list.sort((a, b) => b.price_per_day - a.price_per_day)
    if (aiPick?.ids.length) list.sort((a, b) => +aiPick.ids.includes(b.id) - +aiPick.ids.includes(a.id))
    return list
  }, [items, aiPick, sort])

  const samples = !!shown?.length && shown.every((i) => isSample(i.id))

  return (
    <main className="page">
      <div className="wrap">
        <div className="page-head">
          <div>
            <p className="eyebrow">Browse</p>
            <h1>What would you like to <em>rent?</em></h1>
          </div>
          <div className="search" role="search">
            <MagnifyingGlassIcon size={18} weight="bold" aria-hidden />
            <input className="input" type="search" placeholder="Search drills, tents, cameras…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
            {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Clear search"><XIcon size={14} weight="bold" /></button>}
          </div>
        </div>

        {api.AI_ENABLED && <Concierge onPick={setAiPick} />}

        <div className="toolbar">
          <div className="chips" role="tablist" aria-label="Categories">
            {[{ id: 0, name: 'All' }, ...CATEGORIES].map((c) => (
              <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip filter ${cat === c.id ? 'on' : ''}`} onClick={() => pickCat(c.id)}>
                {cat === c.id && <motion.span layoutId="chip-bg" className="chip-bg" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                {c.id ? <CatIcon id={c.id} size={15} color={cat === c.id ? '#F5EFE3' : '#1E4D3A'} /> : null}
                {c.name}
              </button>
            ))}
          </div>
          <div className="toolbar-right">
            {shown && <span className="muted count" aria-live="polite">{shown.length} item{shown.length === 1 ? '' : 's'}</span>}
            <label className="sr-only" htmlFor="sort">Sort</label>
            <select id="sort" className="input select-sm" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="new">Newest</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
          </div>
        </div>

        {samples && !api.DEMO && (
          <div className="notice" role="note"><InfoIcon size={18} weight="fill" />No one has listed in this category yet, so these are sample items to show how LendIt works. They can’t be booked.</div>
        )}

        {error ? (
          <ErrorState title="Couldn’t load items" message={error} onRetry={() => setNonce((n) => n + 1)} />
        ) : !shown ? (
          <div className="grid" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} />)}</div>
        ) : shown.length === 0 ? (
          <Empty icon={<PackageIcon size={42} weight="fill" />} title={q ? `No results for “${q}”` : 'Nothing here yet'}>
            <p className="muted">{q ? 'Try a shorter search or another category.' : 'Be the first to list one.'}</p>
            {q ? <button className="btn ghost" onClick={() => setQ('')}>Clear search</button> : <Link className="btn" to="/list">List an item</Link>}
          </Empty>
        ) : (
          <motion.div className="grid" layout>
            <AnimatePresence mode="popLayout">
              {shown.map((it, i) => (
                <div key={it.id} style={{ position: 'relative' }}>
                  {aiPick?.ids.includes(it.id) && <span className="chip dark pick-badge"><SparkleIcon size={12} weight="fill" />AI pick</span>}
                  <ItemCard item={it} index={i} onOpen={openItem} />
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
      setReply((err as Error).message)
    } finally { setBusy(false) }
  }
  return (
    <form onSubmit={ask} className="panel" style={{ marginBottom: 18, padding: 16, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <SparkleIcon size={22} weight="fill" color="#B88A56" />
        <input className="input" aria-label="Ask the LendIt assistant" style={{ border: 0, padding: 8 }} placeholder="Ask Lendit: “Camping in Murree for 3 days, budget 5k”" value={msg} onChange={(e) => setMsg(e.target.value)} />
        <button className="btn sm" disabled={busy}>{busy ? <Spinner size={16} /> : 'Ask'}</button>
      </div>
      <AnimatePresence>{reply && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ whiteSpace: 'pre-wrap' }}>{reply}</motion.p>}</AnimatePresence>
    </form>
  )
}

/* ---------- item detail + booking ---------- */
function ItemDetail({ item, onDone, onDeleted }: { item: Item; onDone: () => void; onDeleted?: (id: string) => void }) {
  const { user, profile, toast } = useApp()
  const nav = useNavigate()
  const [today] = useState(() => isoDate(new Date()))
  const [start, setStart] = useState(() => isoDate(addDays(new Date(), 1)))
  const [end, setEnd] = useState(() => isoDate(addDays(new Date(), 2)))
  const [busy, setBusy] = useState(false)
  const days = daysBetween(start, end)
  const q = quote(item.price_per_day, item.deposit, days)
  const mine = !!user && item.owner_id === user.id
  const sample = isSample(item.id)
  const bookable = !sample || api.DEMO
  const here = `/browse?item=${encodeURIComponent(item.id)}`
  const badDates = !start || !end || end < start || start < today

  const book = async () => {
    if (!user) return nav(`/signin?next=${encodeURIComponent(here)}`)
    if (profile?.kyc_status !== 'verified') return nav('/verify')
    if (badDates) return toast('Pick a start date from today, and an end date after it', true)
    setBusy(true)
    try {
      await api.createBooking(item, start, end)
      toast('Request sent to the lender')
      onDone(); nav('/rentals')
    } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) }
  }

  const share = async () => {
    const url = window.location.origin + here
    try {
      if (navigator.share) await navigator.share({ title: item.title, text: `${item.title} on LendIt`, url })
      else { await navigator.clipboard.writeText(url); toast('Link copied') }
    } catch { /* user cancelled */ }
  }

  return (
    <div className="detail">
      <motion.div className="icard-tile detail-tile" style={{ background: CAT_TINT[(item.category_id - 1) % 4] }}>
        {item.photos[0] ? <img src={item.photos[0]} alt={item.title} /> : <CatIcon id={item.category_id} size={80} />}
      </motion.div>
      {item.photos.length > 1 && (
        <div className="thumbs">{item.photos.slice(1, 5).map((u) => <img key={u} src={u} alt="" loading="lazy" />)}</div>
      )}
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.05 } } }}>
        {[
          <div key="h" className="detail-head">
            <h2>{item.title}</h2>
            <button className="icon-btn" onClick={share} aria-label="Share this item"><ShareNetworkIcon size={18} weight="bold" /></button>
          </div>,
          <p key="m" className="muted detail-meta"><MapPinIcon size={16} weight="fill" />Pickup {item.area} · {CATEGORIES[item.category_id - 1]?.name}</p>,
          <p key="d" className="detail-desc">{item.description || 'No description yet.'}</p>,
          <div key="o" className="row"><span>Lender</span><span className="row-val">{sample ? 'Sample listing' : 'NUST student'}{item.owner_verified && !sample && <span className="vchip"><SealCheckIcon size={13} weight="fill" />ID verified</span>}</span></div>,
          <div key="p" className="row"><span>Price per day</span><b>{pkr(item.price_per_day)}</b></div>,
          <div key="r" className="row"><span>Refundable deposit</span><b>{pkr(item.deposit)}</b></div>,
        ].map((el, i) => <motion.div key={i} variants={{ h: { opacity: 0, y: 14 }, s: { opacity: 1, y: 0 } }}>{el}</motion.div>)}
      </motion.div>

      {!mine && !bookable && (
        <div className="notice" style={{ marginTop: 22 }}><InfoIcon size={18} weight="fill" />This is a sample item to show how LendIt works. Real listings from NUST students can be booked.</div>
      )}

      {!mine && bookable && (
        <div className="booking">
          <p className="booking-h"><CalendarBlankIcon size={18} weight="fill" />Pick your dates</p>
          <div className="two">
            <div className="field"><label htmlFor="d1">From</label><input id="d1" className="input" type="date" min={today} value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value) }} /></div>
            <div className="field"><label htmlFor="d2">To</label><input id="d2" className="input" type="date" min={start || today} value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          <div className="chips" aria-label="Quick durations">{[1, 2, 3, 7].map((n) => (
            <button key={n} className={`chip ${days === n ? 'dark' : ''}`} aria-pressed={days === n} onClick={() => start && setEnd(isoDate(addDays(parseDate(start), n - 1)))}>{n} day{n > 1 ? 's' : ''}</button>
          ))}</div>
          <div className="quote">
            <div className="row"><span>Rental ({days} × {pkr(item.price_per_day)})</span><span>{pkr(q.rent)}</span></div>
            <div className="row"><span>Refundable deposit</span><span>{pkr(q.deposit)}</span></div>
            <div className="row"><span>LendIt service fee (10%)</span><span>{pkr(q.fee)}</span></div>
            <motion.div className="row total" key={q.total} initial={{ scale: 0.97 }} animate={{ scale: 1 }}><span>Total at pickup</span><span>{pkr(q.total)}</span></motion.div>
          </div>
          <button className="btn block" style={{ marginTop: 12 }} onClick={book} disabled={busy || (!!user && badDates)}>
            {busy ? <Spinner /> : <SealCheckIcon size={18} weight="fill" />}
            {!user ? 'Sign in to rent' : profile?.kyc_status !== 'verified' ? 'Verify ID to rent' : 'Request booking'}
          </button>
          <p className="muted fine">The lender confirms first. Their name and number are shared with you once they accept. You pay at pickup; the deposit comes back after return.</p>
        </div>
      )}
      {mine && (
        <div style={{ marginTop: 20, display: 'grid', gap: 10 }}>
          <p className="chip" style={{ justifySelf: 'start' }}>This is your listing</p>
          <button className="btn ghost block danger" disabled={busy} onClick={async () => {
            if (!confirm(`Delete “${item.title}”? This can’t be undone.`)) return
            setBusy(true)
            try { await api.deleteItem(item); toast('Listing deleted'); onDeleted?.(item.id); onDone() } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) }
          }}>
            {busy ? <Spinner /> : <TrashIcon size={18} weight="fill" />}Delete listing
          </button>
        </div>
      )}
    </div>
  )
}
