import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { WrenchIcon, TentIcon, CameraIcon, ConfettiIcon, XIcon, SealCheckIcon, MapPinIcon, CircleNotchIcon, WarningCircleIcon, ArrowClockwiseIcon } from '@phosphor-icons/react'
import { gsap, isTouch, prefersReduced } from '../lib/motion'
import { useApp } from '../context/App'
import { isSample, pkr } from '../lib/format'
import { useMedia } from '../lib/useMedia'
import { CATEGORIES } from '../lib/demo'
import type { Item } from '../lib/types'

/* ---------- brand mark: the two rental arrows from her logo ---------- */
export function Mark({ size = 22, color = '#F5EFE3', spin = false }: { size?: number; color?: string; spin?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className={spin ? 'mark-spin' : ''} aria-hidden>
      <path d="M12 30a20 20 0 0 1 34-12" />
      <path d="M46 6v12H34" />
      <path d="M52 34a20 20 0 0 1-34 12" />
      <path d="M18 58V46h12" />
    </svg>
  )
}

/* ---------- category visuals ---------- */
export const CAT_ICON = [WrenchIcon, TentIcon, CameraIcon, ConfettiIcon]
export const CAT_TINT = ['#C9D6BC', '#F0E4CC', '#B9CCAE', '#E6DCC4']
export const CatIcon = ({ id, size = 40, color = '#1E4D3A' }: { id: number; size?: number; color?: string }) => {
  const I = CAT_ICON[(id - 1) % 4]
  return <I size={size} weight="fill" color={color} />
}

/* ---------- magnetic wrapper ---------- */
export function Magnetic({ children, strength = 0.35 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || isTouch() || prefersReduced()) return
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      xTo((e.clientX - (r.left + r.width / 2)) * strength)
      yTo((e.clientY - (r.top + r.height / 2)) * strength)
    }
    const leave = () => { xTo(0); yTo(0) }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [strength])
  return <span ref={ref} style={{ display: 'inline-block' }}>{children}</span>
}

/* ---------- custom cursor: dot + lagging ring that grows over [data-cursor] ---------- */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (isTouch() || prefersReduced()) return
    const dx = gsap.quickTo(dot.current, 'x', { duration: 0.08 }), dy = gsap.quickTo(dot.current, 'y', { duration: 0.08 })
    const rx = gsap.quickTo(ring.current, 'x', { duration: 0.45 }), ry = gsap.quickTo(ring.current, 'y', { duration: 0.45 })
    const move = (e: PointerEvent) => {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY)
      const t = (e.target as HTMLElement).closest?.('[data-cursor]') as HTMLElement | null
      ring.current!.classList.toggle('big', !!t)
      label.current!.textContent = t?.dataset.cursor || ''
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  return (
    <>
      <div ref={dot} className="cursor cursor-dot" />
      <div ref={ring} className="cursor cursor-ring"><span ref={label} /></div>
    </>
  )
}

/* ---------- sheet: side panel on desktop, swipe-to-dismiss bottom sheet on mobile ---------- */
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const { lockScroll } = useApp()
  const drag = useDragControls()
  const mobile = useMedia('(max-width: 640px)')
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    lockScroll(open)
    if (!open) return
    // move focus into the dialog, give it back to whatever opened it on close
    const prev = document.activeElement as HTMLElement | null
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('.sheet-x')?.focus(), 60)
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab' || !panel.current) return
      // keep Tab inside the sheet
      const f = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', k)
    return () => { clearTimeout(t); window.removeEventListener('keydown', k); lockScroll(false); prev?.focus?.() }
  }, [open, onClose, lockScroll])
  const end = (_: unknown, i: PanInfo) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.aside
            ref={panel}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            data-lenis-prevent
            initial={mobile ? { y: '100%' } : { x: '100%' }}
            animate={mobile ? { y: 0 } : { x: 0 }}
            exit={mobile ? { y: '100%' } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag={mobile ? 'y' : false}
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={end}
          >
            <div className="sheet-handle" onPointerDown={(e) => drag.start(e)} style={{ touchAction: 'none', padding: '10px 0' }} />
            <button className="sheet-x" onClick={onClose} aria-label="Close"><XIcon size={18} weight="bold" /></button>
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

/* ---------- item card with 3D tilt ---------- */
export function ItemCard({ item, onOpen, index = 0 }: { item: Item; onOpen: (i: Item) => void; index?: number }) {
  const ref = useRef<HTMLButtonElement>(null)
  const sample = isSample(item.id)
  const cat = CATEGORIES[item.category_id - 1]?.name.split(' ')[0]
  const tilt = (e: React.PointerEvent) => {
    if (isTouch() || prefersReduced()) return
    const r = ref.current!.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5
    gsap.to(ref.current, { rotateY: px * 6, rotateX: -py * 6, y: -4, duration: 0.4, transformPerspective: 900 })
  }
  const reset = () => gsap.to(ref.current, { rotateX: 0, rotateY: 0, y: 0, duration: 0.6, ease: 'elastic.out(1,0.5)' })
  return (
    <motion.button
      ref={ref}
      layout
      className="icard"
      data-cursor="View"
      aria-label={`${item.title}, ${pkr(item.price_per_day)} per day, pickup ${item.area}`}
      onClick={() => onOpen(item)}
      onPointerMove={tilt}
      onPointerLeave={reset}
      initial={{ opacity: 0, y: 30, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26, delay: Math.min(index, 12) * 0.03 }}
      whileTap={{ scale: 0.97 }}
    >
      <div className="icard-tile" style={{ background: CAT_TINT[(item.category_id - 1) % 4] }}>
        {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" decoding="async" /> : <CatIcon id={item.category_id} size={44} />}
        <span className="icard-tag">{sample ? 'Sample' : cat}</span>
      </div>
      <b className="icard-title">{item.title}</b>
      <span className="icard-area"><MapPinIcon size={14} weight="fill" />{item.area}</span>
      <div className="icard-foot">
        <span className="icard-price">{pkr(item.price_per_day)}<small>/day</small></span>
        {item.owner_verified && !sample && <span className="vchip" title="Lender is ID verified"><SealCheckIcon size={13} weight="fill" />Verified</span>}
      </div>
    </motion.button>
  )
}

/** Skeleton shaped like an ItemCard, so the grid doesn't jump when data arrives. */
export function CardSkeleton() {
  return (
    <div className="icard sk-card" aria-hidden>
      <div className="skeleton" style={{ aspectRatio: '4 / 3', borderRadius: 18, marginBottom: 10 }} />
      <div className="skeleton" style={{ height: 18, width: '70%', borderRadius: 8 }} />
      <div className="skeleton" style={{ height: 14, width: '40%', borderRadius: 8, marginTop: 6 }} />
      <div className="skeleton" style={{ height: 20, width: '50%', borderRadius: 8, marginTop: 12 }} />
    </div>
  )
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <CircleNotchIcon size={size} weight="bold" className="spin" aria-hidden />
}

/** Error with a retry button, for any load that can fail. */
export function ErrorState({ title = 'Something went wrong', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Empty icon={<WarningCircleIcon size={42} weight="fill" />} title={title} tone="bad">
      <p className="muted" style={{ maxWidth: 420 }}>{message || 'Check your connection and try again.'}</p>
      {onRetry && (
        <button className="btn ghost" disabled={busy} onClick={async () => { setBusy(true); try { await onRetry() } finally { setBusy(false) } }}>
          {busy ? <Spinner /> : <ArrowClockwiseIcon size={18} weight="bold" />}Try again
        </button>
      )}
    </Empty>
  )
}

export function Empty({ icon, title, children, tone }: { icon: ReactNode; title: string; children?: ReactNode; tone?: 'bad' }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} role={tone === 'bad' ? 'alert' : undefined}>
      <motion.div className={`ico ${tone ?? ''}`} initial={{ rotate: -12, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>{icon}</motion.div>
      <h2 style={{ fontSize: 34 }}>{title}</h2>
      {children}
    </motion.div>
  )
}
