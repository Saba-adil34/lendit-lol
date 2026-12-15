import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ReceiptIcon, CameraIcon, CheckIcon, XIcon, WarningIcon, PhoneIcon, WhatsappLogoIcon, LockKeyIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { pkr, prettyDate } from '../lib/format'
import type { Booking, BookingStage } from '../lib/types'
import { Empty, ErrorState, Sheet, Spinner } from '../components/ui'
import { Camera } from '../components/Camera'
import { useApp } from '../context/App'

const CONTACT_STAGES: BookingStage[] = ['accepted', 'handed_over', 'returned', 'disputed']

/** Shows the other person's name + phone once the booking is accepted. */
function Contact({ b }: { b: Booking }) {
  const [c, setC] = useState<{ full_name: string; phone: string } | null>(null)
  const open = CONTACT_STAGES.includes(b.stage)
  useEffect(() => {
    if (!open) return
    let live = true
    api.bookingContact(b).then((x) => live && setC(x)).catch(() => live && setC(null))
    return () => { live = false }
  }, [b.id, b.stage, open]) // eslint-disable-line react-hooks/exhaustive-deps
  const who = b.role === 'renter' ? 'lender' : 'renter'
  if (!open) {
    if (b.stage !== 'requested') return null
    return <p className="muted" style={{ fontSize: 14, display: 'flex', gap: 6, alignItems: 'center', margin: '0 0 12px' }}><LockKeyIcon size={15} weight="fill" />The {who}’s name and number appear once the booking is accepted.</p>
  }
  if (!c) return null
  const digits = c.phone.replace(/\D/g, '')
  const wa = digits.startsWith('0') ? '92' + digits.slice(1) : digits
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="contact">
      <div><span className="muted" style={{ fontSize: 13 }}>Your {who}</span><br /><b>{c.full_name || 'NUST student'}</b> · {c.phone}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <a className="btn sm" href={`tel:${digits}`} aria-label={`Call ${c.full_name || who}`}><PhoneIcon size={16} weight="fill" />Call</a>
        <a className="btn sm sage" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><WhatsappLogoIcon size={16} weight="fill" />WhatsApp</a>
      </div>
    </motion.div>
  )
}

const FLOW: BookingStage[] = ['requested', 'accepted', 'handed_over', 'returned', 'completed']
const LABEL: Record<BookingStage, string> = {
  requested: 'Requested', accepted: 'Accepted', handed_over: 'Handed over', returned: 'Returned',
  completed: 'Completed', declined: 'Declined', cancelled: 'Cancelled', disputed: 'Disputed',
}

/** Which buttons each side sees at each stage. Mirrors transition_booking() in SQL. */
type Act = { to: BookingStage; label: string; photo?: boolean; danger?: boolean }
const CONFIRM: Partial<Record<BookingStage, string>> = {
  declined: 'Decline this request? The renter will be told it’s not available.',
  cancelled: 'Cancel this booking? This can’t be undone.',
  disputed: 'Report damage? An admin will compare the handover and return photos. You have 48 hours after return.',
}
function actions(b: Booking): Act[] {
  // Demo mode has no second account, so show both sides' buttons to walk the whole flow.
  if (api.DEMO) {
    const all = [...forRole(b, true), ...forRole(b, false)]
    return all.filter((a, i) => all.findIndex((x) => x.to === a.to) === i)
  }
  return forRole(b, b.role === 'owner')
}
function forRole(b: Booking, o: boolean): Act[] {
  switch (b.stage) {
    case 'requested': return o ? [{ to: 'accepted', label: 'Accept' }, { to: 'declined', label: 'Decline', danger: true }] : [{ to: 'cancelled', label: 'Cancel request', danger: true }]
    case 'accepted': return o ? [{ to: 'handed_over', label: 'Confirm handover', photo: true }, { to: 'cancelled', label: 'Cancel', danger: true }] : [{ to: 'cancelled', label: 'Cancel', danger: true }]
    case 'handed_over': return o ? [] : [{ to: 'returned', label: 'Confirm return', photo: true }]
    case 'returned': return o ? [{ to: 'completed', label: 'All good, release deposit' }, { to: 'disputed', label: 'Report damage', danger: true }] : []
    default: return []
  }
}

export default function Rentals() {
  const { user, toast } = useApp()
  const [list, setList] = useState<Booking[] | null>(null)
  const [tab, setTab] = useState<'renter' | 'owner'>('renter')
  const [pending, setPending] = useState<{ b: Booking; to: BookingStage } | null>(null)
  const [shot, setShot] = useState<Blob | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => api.myBookings().then((l) => { setList(l); setError('') }).catch((e) => setError((e as Error).message)), [])
  useEffect(() => { if (user) load() }, [load, user])

  const go = async (b: Booking, to: BookingStage, photo?: Blob) => {
    if (CONFIRM[to] && !photo && !confirm(CONFIRM[to])) return
    setBusy(b.id + to)
    try { await api.moveBooking(b, to, photo); toast(`Booking ${LABEL[to].toLowerCase()}`); await load() } catch (e) { toast((e as Error).message, true) } finally { setBusy(''); setPending(null); setShot(null) }
  }

  if (!user) return (
    <main className="page"><div className="wrap"><Empty icon={<ReceiptIcon size={42} weight="fill" />} title="Your rentals live here"><Link className="btn" to="/signin?next=/rentals">Sign in</Link></Empty></div></main>
  )

  const shown = (list ?? []).filter((b) => b.role === tab)
  const count = (r: 'renter' | 'owner') => (list ?? []).filter((b) => b.role === r).length
  const closeShot = () => { if (busy) return; setPending(null); setShot(null) }
  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 860 }}>
        <div className="page-head"><div><p className="eyebrow">Your activity</p><h1>Rentals</h1></div></div>
        <div className="tabs" role="tablist" aria-label="Rentals">
          {(['renter', 'owner'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? 'on' : ''}>
              {t === 'renter' ? 'Renting' : 'Lending'}
              {list && <span className="tab-count">{count(t)}</span>}
              {tab === t && <motion.span layoutId="rent-tab" className="tab-line" />}
            </button>
          ))}
        </div>

        {error ? <ErrorState title="Couldn’t load your rentals" message={error} onRetry={load} /> : !list ? (
          <div style={{ display: 'grid', gap: 14 }} aria-busy="true">{[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 170 }} />)}</div>
        ) : shown.length === 0 ? (
          <Empty icon={<ReceiptIcon size={42} weight="fill" />} title={tab === 'renter' ? 'No bookings yet' : 'Nothing lent yet'}>
            <p className="muted">Need something? Just Rent It!</p>
            <Link className="btn" to={tab === 'renter' ? '/browse' : '/list'}>{tab === 'renter' ? 'Browse items' : 'List an item'}</Link>
          </Empty>
        ) : (
          <motion.div layout style={{ display: 'grid', gap: 14 }}>
            <AnimatePresence>
              {shown.map((b) => {
                const idx = FLOW.indexOf(b.stage)
                return (
                  <motion.article key={b.id} layout className="panel" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
                    <div className="bk-head">
                      <div>
                        <h3>{b.item_title}</h3>
                        <p className="muted">{prettyDate(b.start_date)} → {prettyDate(b.end_date)} · {b.days} day{b.days > 1 ? 's' : ''} · #{String(b.id).slice(0, 8)}</p>
                      </div>
                      <div className="bk-total"><b>{pkr(b.total)}</b><small className="muted">incl. {pkr(b.deposit)} deposit</small></div>
                    </div>
                    <div className="steps" style={{ margin: '14px 0' }} aria-label={`Status: ${LABEL[b.stage]}`}>
                      {idx >= 0 ? FLOW.map((s, i) => (
                        <motion.span key={s} className={i <= idx ? 'd' : ''} initial={false} animate={{ scale: i === idx ? [1, 1.12, 1] : 1 }}>{LABEL[s]}</motion.span>
                      )) : <span className={`d ${b.stage === 'disputed' ? 'warn' : 'stop'}`}>{LABEL[b.stage]}</span>}
                    </div>
                    <Contact b={b} />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {actions(b).map((a) => (
                        <button key={a.to} className={`btn sm ${a.danger ? 'ghost danger' : ''}`} disabled={!!busy}
                          onClick={() => (a.photo ? setPending({ b, to: a.to }) : go(b, a.to))}>
                          {busy === b.id + a.to ? <Spinner size={16} /> : a.photo ? <CameraIcon size={16} weight="fill" /> : a.danger ? (a.to === 'disputed' ? <WarningIcon size={16} weight="fill" /> : <XIcon size={16} weight="bold" />) : <CheckIcon size={16} weight="bold" />}
                          {a.label}
                        </button>
                      ))}
                      {b.stage === 'completed' && <p className="muted" style={{ fontSize: 14 }}>{b.role === 'renter' ? `${pkr(b.deposit)} deposit returned to you.` : `${pkr(b.rent)} earned.`}</p>}
                    </div>
                  </motion.article>
                )
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      <Sheet open={!!pending} onClose={closeShot} label="Condition photo">
        {pending && (
          <div style={{ display: 'grid', gap: 16, marginTop: 30 }}>
            <h2 style={{ fontSize: 34 }}>Condition photo</h2>
            <p className="muted">Take a clear photo of the item. It’s timestamped and stored privately with this booking.</p>
            <Camera facing="environment" onShot={(b) => setShot(b)} />
            <button className="btn block" disabled={!shot || !!busy} onClick={() => go(pending.b, pending.to, shot!)}>
              {busy ? <Spinner /> : <CheckIcon size={18} weight="bold" />}{pending.to === 'handed_over' ? 'Confirm handover' : 'Confirm return'}
            </button>
          </div>
        )}
      </Sheet>
    </main>
  )
}
