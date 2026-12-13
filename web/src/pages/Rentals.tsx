import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ReceiptIcon, CameraIcon, CheckIcon, XIcon, CircleNotchIcon, WarningIcon, PhoneIcon, WhatsappLogoIcon, LockKeyIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { pkr, prettyDate } from '../lib/format'
import type { Booking, BookingStage } from '../lib/types'
import { Empty, Sheet } from '../components/ui'
import { Camera } from '../components/Camera'
import { useApp } from '../context/App'

const CONTACT_STAGES: BookingStage[] = ['accepted', 'handed_over', 'returned', 'disputed']

/** Shows the other person's name + phone once the booking is accepted. */
function Contact({ b }: { b: Booking }) {
  const [c, setC] = useState<{ full_name: string; phone: string } | null>(null)
  const open = CONTACT_STAGES.includes(b.stage)
  useEffect(() => { if (open) api.bookingContact(b).then(setC).catch(() => setC(null)) }, [b, open])
  const who = b.role === 'renter' ? 'lender' : 'renter'
  if (!open) {
    if (b.stage !== 'requested') return null
    return <p className="muted" style={{ fontSize: 14, display: 'flex', gap: 6, alignItems: 'center', margin: '0 0 12px' }}><LockKeyIcon size={15} weight="fill" />The {who}’s name and number appear once the booking is accepted.</p>
  }
  if (!c) return null
  const digits = c.phone.replace(/\D/g, '')
  const wa = digits.startsWith('0') ? '92' + digits.slice(1) : digits
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '12px 14px', borderRadius: 16, background: '#ECE4D3', margin: '0 0 12px' }}>
      <div><span className="muted" style={{ fontSize: 13 }}>Your {who}</span><br /><b>{c.full_name || 'NUST student'}</b> · {c.phone}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <a className="btn sm" href={`tel:${digits}`}><PhoneIcon size={16} weight="fill" />Call</a>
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

  const load = useCallback(() => { api.myBookings().then(setList) }, [])
  useEffect(() => { load() }, [load, user])

  const go = async (b: Booking, to: BookingStage, photo?: Blob) => {
    setBusy(b.id + to)
    try { await api.moveBooking(b, to, photo); toast(LABEL[to]); load() } catch (e) { toast((e as Error).message, true) } finally { setBusy(''); setPending(null); setShot(null) }
  }

  if (!user) return (
    <main className="page"><div className="wrap"><Empty icon={<ReceiptIcon size={42} weight="fill" />} title="Your rentals live here"><Link className="btn" to="/signin?next=/rentals">Sign in</Link></Empty></div></main>
  )

  const shown = (list ?? []).filter((b) => b.role === tab)
  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 860 }}>
        <div className="page-head"><div><p className="eyebrow">Your activity</p><h1>Rentals</h1></div></div>
        <div style={{ display: 'flex', gap: 4, marginBottom: 20, position: 'relative' }}>
          {(['renter', 'owner'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} style={{ position: 'relative', padding: '10px 18px', fontWeight: 500 }}>
              {t === 'renter' ? 'Renting' : 'Lending'}
              {tab === t && <motion.span layoutId="rent-tab" style={{ position: 'absolute', left: 8, right: 8, bottom: 0, height: 3, borderRadius: 3, background: '#1E4D3A' }} />}
            </button>
          ))}
        </div>

        {!list ? <div className="skeleton" style={{ height: 160 }} /> : shown.length === 0 ? (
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <h3 style={{ fontSize: 26 }}>{b.item_title}</h3>
                        <p className="muted" style={{ fontSize: 15 }}>{prettyDate(b.start_date)} → {prettyDate(b.end_date)} · {b.days} day{b.days > 1 ? 's' : ''} · #{String(b.id).slice(0, 8)}</p>
                      </div>
                      <b style={{ fontSize: 20 }}>{pkr(b.total)}</b>
                    </div>
                    <div className="steps" style={{ margin: '14px 0' }}>
                      {idx >= 0 ? FLOW.map((s, i) => (
                        <motion.span key={s} className={i <= idx ? 'd' : ''} initial={false} animate={{ scale: i === idx ? [1, 1.12, 1] : 1 }}>{LABEL[s]}</motion.span>
                      )) : <span className="d" style={{ background: '#9b2c1f' }}>{LABEL[b.stage]}</span>}
                    </div>
                    <Contact b={b} />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {actions(b).map((a) => (
                        <button key={a.to} className={`btn sm ${a.danger ? 'ghost' : ''}`} disabled={!!busy}
                          onClick={() => (a.photo ? setPending({ b, to: a.to }) : go(b, a.to))}>
                          {busy === b.id + a.to ? <CircleNotchIcon size={16} className="mark-spin" style={{ animationDuration: '.8s' }} /> : a.photo ? <CameraIcon size={16} weight="fill" /> : a.danger ? (a.to === 'disputed' ? <WarningIcon size={16} weight="fill" /> : <XIcon size={16} weight="bold" />) : <CheckIcon size={16} weight="bold" />}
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

      <Sheet open={!!pending} onClose={() => { setPending(null); setShot(null) }} label="Condition photo">
        {pending && (
          <div style={{ display: 'grid', gap: 16, marginTop: 30 }}>
            <h2 style={{ fontSize: 34 }}>Condition photo</h2>
            <p className="muted">Take a clear photo of the item. It’s timestamped and stored privately with this booking.</p>
            <Camera facing="environment" onShot={(b) => setShot(b)} />
            <button className="btn block" disabled={!shot || !!busy} onClick={() => go(pending.b, pending.to, shot!)}>
              <CheckIcon size={18} weight="bold" />{LABEL[pending.to]}
            </button>
          </div>
        )}
      </Sheet>
    </main>
  )
}
