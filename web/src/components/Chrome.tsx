import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, useMotionValueEvent, useScroll } from 'motion/react'
import { HouseIcon, StorefrontIcon, ReceiptIcon, PlusCircleIcon, UserCircleIcon, ShieldCheckIcon } from '@phosphor-icons/react'
import { Magnetic, Mark } from './ui'
import { useApp } from '../context/App'
import { gsap, prefersReduced } from '../lib/motion'

const LINKS = [
  { to: '/', label: 'Discover', icon: HouseIcon },
  { to: '/browse', label: 'Browse', icon: StorefrontIcon },
  { to: '/rentals', label: 'Rentals', icon: ReceiptIcon },
  { to: '/list', label: 'List', icon: PlusCircleIcon },
]

/* ---------- top pill nav: collapses to a compact pill while scrolling down ---------- */
export function Nav() {
  const { user, profile } = useApp()
  const { pathname } = useLocation()
  const { scrollY } = useScroll()
  const [compact, setCompact] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0
    setCompact(y > 140 && y > prev)
  })
  const active = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to))
  return (
    <header className="nav">
      <motion.nav className="nav-pill" layout transition={{ type: 'spring', stiffness: 400, damping: 34 }} aria-label="Main">
        <Link to="/" className="nav-logo" aria-label="Lendit home">
          <motion.span layout className="mark" whileHover={{ rotate: 180 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}>
            <Mark size={20} />
          </motion.span>
          <AnimatePresence initial={false}>
            {!compact && (
              <motion.span initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0, width: 0 }} style={{ overflow: 'hidden' }}>
                LendIt
              </motion.span>
            )}
          </AnimatePresence>
        </Link>
        <AnimatePresence initial={false}>
          {!compact && (
            <motion.div className="nav-links" initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0, width: 0 }}>
              {LINKS.map((l) => (
                <NavLink key={l.to} to={l.to} className={`nav-link ${active(l.to) ? 'active' : ''}`}>
                  {active(l.to) && <motion.span layoutId="nav-bg" className="bg" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />}
                  {l.label}
                </NavLink>
              ))}
              {profile?.is_admin && (
                <NavLink to="/admin" className={`nav-link ${active('/admin') ? 'active' : ''}`}>
                  {active('/admin') && <motion.span layoutId="nav-bg" className="bg" />}
                  Admin
                </NavLink>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <Magnetic>
          {user ? (
            <Link to="/verify" className="btn sm nav-cta" data-cursor="You">
              {profile?.kyc_status === 'verified' ? <ShieldCheckIcon size={18} weight="fill" /> : <UserCircleIcon size={18} weight="fill" />}
              {compact ? '' : profile?.full_name?.split(' ')[0] || 'Account'}
            </Link>
          ) : (
            <Link to="/signin" className="btn sm nav-cta">Sign in</Link>
          )}
        </Magnetic>
      </motion.nav>
    </header>
  )
}

/* ---------- mobile bottom tab bar ---------- */
export function TabBar() {
  const { pathname } = useLocation()
  const active = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to))
  return (
    <nav className="tabbar" aria-label="Tabs">
      {LINKS.map((l) => {
        const I = l.icon
        const on = active(l.to)
        return (
          <Link key={l.to} to={l.to} aria-current={on ? 'page' : undefined}>
            {on && <motion.span layoutId="tab-bg" className="bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
            <motion.span animate={{ y: on ? -1 : 0, scale: on ? 1.12 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
              <I size={24} weight="fill" color={on ? '#C9D6BC' : '#F5EFE3'} />
            </motion.span>
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}

/* ---------- preloader: the counting ring from her design, which then becomes the logo ---------- */
export function Preloader({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const num = useRef<HTMLSpanElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (prefersReduced()) { onDone(); return }
    const o = { v: 0 }
    const C = 2 * Math.PI * 104
    const tl = gsap.timeline({ onComplete: onDone })
    tl.to(o, {
      v: 100, duration: 1.6, ease: 'power2.inOut',
      onUpdate: () => {
        num.current!.textContent = String(Math.round(o.v))
        arc.current!.style.strokeDashoffset = String(C * (1 - o.v / 100))
      },
    })
      .to(num.current, { yPercent: -120, opacity: 0, duration: 0.4, ease: 'power3.in' })
      .fromTo(mark.current, { scale: 0, rotate: -180 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(1.8)' }, '<0.1')
      .to(root.current!.querySelector('svg.track'), { scale: 1.4, opacity: 0, duration: 0.5 }, '<')
      .to(root.current, { clipPath: 'circle(0% at 50% 50%)', duration: 0.9, ease: 'expo.inOut' }, '+=0.15')
    return () => { tl.kill() }
  }, [onDone])
  return (
    <div ref={root} className="pre" style={{ clipPath: 'circle(150% at 50% 50%)' }} aria-hidden>
      <div className="pre-ring">
        <svg className="track" viewBox="0 0 220 220">
          <circle cx="110" cy="110" r="104" fill="none" stroke="#C9D6BC" strokeWidth="3" />
          <circle ref={arc} cx="110" cy="110" r="104" fill="none" stroke="#1E4D3A" strokeWidth="3" strokeLinecap="round" strokeDasharray={2 * Math.PI * 104} strokeDashoffset={2 * Math.PI * 104} />
        </svg>
        <span ref={num}>0</span>
        <div ref={mark} style={{ position: 'absolute', width: 110, height: 110, borderRadius: '50%', background: '#1E4D3A', display: 'grid', placeItems: 'center', transform: 'scale(0)' }}>
          <Mark size={56} />
        </div>
      </div>
      <div className="pre-word">Rent · Share · Save</div>
    </div>
  )
}

/* ---------- footer with infinite marquee ---------- */
export function Footer() {
  return (
    <footer className="footer on-dark">
      <div className="marquee" aria-hidden>
        <div className="marquee-track">
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k}>Rent <i>✦</i> Share <i>✦</i> Save <i>✦</i> Just <em>Rent It!</em> <i>✦</i>&nbsp;</span>
          ))}
        </div>
      </div>
      <div className="wrap footer-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mark" style={{ width: 38, height: 38, borderRadius: '50%', background: '#F5EFE3', display: 'grid', placeItems: 'center' }}><Mark size={20} color="#1E4D3A" /></span>
          <b className="serif" style={{ fontSize: 22 }}>LendIt</b>
        </div>
        <span className="muted">Because buying isn’t the only option.</span>
        <span className="muted">© {new Date().getFullYear()} LendIt</span>
      </div>
      <div className="wrap credit">
        Developed by <b>NULL DEVS</b> · <b>ALI WAQAS</b> · BS Computer Science, SEECS Batch 2025
      </div>
    </footer>
  )
}
