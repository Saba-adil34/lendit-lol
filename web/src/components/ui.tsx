import { useEffect, useRef, type ReactNode } from 'react'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { WrenchIcon, TentIcon, CameraIcon, ConfettiIcon, XIcon, SealCheckIcon, MapPinIcon } from '@phosphor-icons/react'
import { gsap, isTouch, prefersReduced } from '../lib/motion'
import { useApp } from '../context/App'
import { pkr } from '../lib/format'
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
  const mobile = typeof window !== 'undefined' && window.innerWidth <= 640
  useEffect(() => {
    lockScroll(open)
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); lockScroll(false) }
  }, [open, onClose, lockScroll])
  const end = (_: unknown, i: PanInfo) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.aside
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
  const tilt = (e: React.PointerEvent) => {
    if (isTouch() || prefersReduced()) return
    const r = ref.current!.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5
    gsap.to(ref.current, { rotateY: px * 10, rotateX: -py * 10, y: -4, duration: 0.4, transformPerspective: 800 })
  }
  const reset = () => gsap.to(ref.current, { rotateX: 0, rotateY: 0, y: 0, duration: 0.6, ease: 'elastic.out(1,0.5)' })
  return (
    <motion.button
      ref={ref}
      layout
      className="icard"
      data-cursor="View"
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
        {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <CatIcon id={item.category_id} size={44} />}
      </div>
      <b>{item.title}</b>
      <div className="meta">
        <span>{pkr(item.price_per_day)}/day</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><MapPinIcon size={14} weight="fill" />{item.area}</span>
      </div>
      {item.owner_verified && <span className="vchip" style={{ alignSelf: 'flex-start', marginTop: 4 }}><SealCheckIcon size={13} weight="fill" />ID verified</span>}
    </motion.button>
  )
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <motion.div className="ico" initial={{ rotate: -12, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>{icon}</motion.div>
      <h2 style={{ fontSize: 34 }}>{title}</h2>
      {children}
    </motion.div>
  )
}
