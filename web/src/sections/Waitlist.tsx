import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { PaperPlaneTiltIcon, CheckCircleIcon, ArrowRightIcon, CircleNotchIcon } from '@phosphor-icons/react'
import { gsap, SplitText, useGsap, MQ } from '../lib/motion'
import { Magnetic } from '../components/ui'
import { joinWaitlist } from '../lib/api'

/** Concept: a forest-green circle rises from the bottom edge and swallows the page; the headline scales up out of it. */
export default function Waitlist() {
  const root = useRef<HTMLElement>(null)
  const [email, setEmail] = useState('')
  const [hp, setHp] = useState('')
  const [st, setSt] = useState<'idle' | 'busy' | 'ok' | 'err'>('idle')
  const [msg, setMsg] = useState('')

  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add(`${MQ.desktop}, ${MQ.mobile}`, () => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 85%', end: 'top 10%', scrub: 0.6 } })
      tl.to('.wl-bg', { clipPath: 'circle(150% at 50% 100%)', ease: 'power2.in' })
      const split = new SplitText('.wl-inner h2', { type: 'chars' })
      gsap.from(split.chars, {
        scale: 3, opacity: 0, filter: 'blur(12px)', stagger: { each: 0.03, from: 'center' }, ease: 'power3.out',
        scrollTrigger: { trigger: root.current, start: 'top 45%', end: 'top 0%', scrub: 0.6 },
      })
      gsap.from('.wl-inner > p, .wl-form, .wl-ctas', { y: 40, opacity: 0, stagger: 0.1, scrollTrigger: { trigger: '.wl-form', start: 'top 92%', end: 'top 70%', scrub: true } })
      return () => split.revert()
    })
    mm.add(MQ.reduce, () => { gsap.set('.wl-bg', { clipPath: 'none' }) })
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (hp) return // honeypot
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setSt('err'); setMsg('Please enter a valid email address.'); return }
    setSt('busy'); setMsg('')
    try {
      await joinWaitlist(email.trim())
      setSt('ok'); setMsg('You’re on the list. We’ll email you the day Lendit goes live.'); setEmail('')
    } catch {
      setSt('err'); setMsg('Couldn’t save that just now. Please try again.')
    }
  }

  return (
    <section className="wl on-dark" ref={root} id="notify">
      <div className="wl-bg" />
      <div className="wl-inner">
        <p className="eyebrow" style={{ color: '#C9D6BC', marginBottom: 20 }}>Launching soon</p>
        <h2>Be the first to<br /><em>Rent It.</em></h2>
        <p>Lendit isn’t live yet. Leave your email and we’ll message you the day it opens. Nothing else, no spam.</p>
        <form className="wl-form" onSubmit={submit} noValidate>
          <label className="sr-only" htmlFor="wl-email">Email address</label>
          <input id="wl-email" className="input" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input tabIndex={-1} autoComplete="off" aria-hidden value={hp} onChange={(e) => setHp(e.target.value)} style={{ position: 'absolute', left: -9999, opacity: 0, height: 0 }} />
          <Magnetic>
            <button className="btn light" disabled={st === 'busy'} data-cursor="Send">
              {st === 'busy' ? <CircleNotchIcon size={18} weight="bold" className="mark-spin" style={{ animationDuration: '0.8s' }} /> : <PaperPlaneTiltIcon size={18} weight="fill" />}
              Notify me
            </button>
          </Magnetic>
        </form>
        <div className="wl-status" role="status">
          <AnimatePresence mode="wait">
            {msg && (
              <motion.span key={msg} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: 'flex', gap: 8, alignItems: 'center', color: st === 'err' ? '#f3b9a8' : '#C9D6BC' }}>
                {st === 'ok' && <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}><CheckCircleIcon size={22} weight="fill" /></motion.span>}
                {msg}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="wl-ctas">
          <Magnetic><Link className="btn sage" to="/browse">Start browsing <ArrowRightIcon size={18} weight="bold" /></Link></Magnetic>
        </div>
      </div>
    </section>
  )
}
