import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, SealCheckIcon, GiftIcon, CoinsIcon, PlusCircleIcon } from '@phosphor-icons/react'
import { gsap, SplitText, useGsap, MQ, isTouch } from '../lib/motion'
import { CatIcon, CAT_TINT, Magnetic, Mark } from '../components/ui'

const CARDS = [
  { cls: 'p1', cat: 1, name: 'Cordless drill', meta: 'Rs 300/day · F-7', d: 38 },
  { cls: 'p2', cat: 3, name: 'DSLR kit', meta: 'Rs 780/day · DHA', d: 26 },
  { cls: 'p3', cat: 2, name: 'Four-person tent', meta: 'Rs 540/day · G-11', d: 48 },
  { cls: 'p4', cat: 4, name: 'Party tent', meta: 'Rs 660/day · Bahria', d: 18 },
]
const CHIPS = [
  { cls: 'c1', t: 'Unlock rewards', I: GiftIcon, d: 30 },
  { cls: 'c2', t: 'Verified owners', I: SealCheckIcon, d: 44 },
  { cls: 'c3', t: 'Earn points', I: CoinsIcon, d: 22 },
]

/**
 * Concept: cinematic entrance → on scroll, the whole cream page is clipped into a
 * shrinking circle that becomes a floating sphere on the forest-green manifesto.
 */
export default function Hero({ start }: { start: boolean }) {
  const root = useRef<HTMLElement>(null)

  // Entrance (runs once the preloader finishes)
  useGsap(root, () => {
    if (!start) return
    const split = new SplitText('.hero-h1 .ln-in', { type: 'chars', charsClass: 'ch' })
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
    tl.from('.hero-copy .eyebrow', { y: 20, opacity: 0, duration: 0.8 })
      .from(split.chars, { yPercent: 115, rotate: 10, duration: 1.2, stagger: 0.025 }, '<0.1')
      .from('.hero-sub .m', { scale: 0, rotate: -270, duration: 1.2, ease: 'back.out(1.6)' }, '<0.3')
      .from('.hero-sub, .hero-ctas > *', { y: 26, opacity: 0, duration: 0.9, stagger: 0.08 }, '<0.3')
      .from('.pc', { opacity: 0, scale: 0.6, y: 80, rotate: (i) => [-14, 12, -8, 10][i], duration: 1.3, stagger: 0.09 }, '<-0.2')
      .from('.float-chip', { opacity: 0, scale: 0, duration: 0.8, stagger: 0.1, ease: 'back.out(2)' }, '<0.3')
      .from('.scroll-ind', { opacity: 0, y: 10, duration: 0.6 }, '<0.4')

    // Rent → Share → Save word rotator
    const words = gsap.utils.toArray<HTMLElement>('.rotator span')
    const rot = gsap.timeline({ repeat: -1, delay: 2 })
    words.forEach((_, i) => {
      if (i === words.length - 1) return
      rot.to('.rotator .rail', { yPercent: (-100 / words.length) * (i + 1), duration: 0.7, ease: 'expo.inOut' }, '+=1.4')
    })
    rot.set('.rotator .rail', { yPercent: 0 })
  }, [start])

  // Scroll: clip the stage into a sphere; cards fly outward at depth-based speeds
  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add({ d: MQ.desktop, m: MQ.mobile }, (c) => {
      const mobile = !!c.conditions?.m
      const tl = gsap.timeline({
        scrollTrigger: { trigger: root.current, start: 'top top', end: mobile ? '+=90%' : '+=130%', pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true },
      })
      tl.fromTo('.hero-stage', { clipPath: () => `circle(${Math.ceil(Math.hypot(innerWidth, innerHeight) / 2) + 2}px at 50% 50%)` }, { clipPath: `circle(${mobile ? 38 : 46}px at 50% 50%)`, ease: 'power2.inOut', duration: 1 }, 0)
        .to('.hero-copy', { scale: 0.55, opacity: 0, ease: 'power2.in', duration: 0.75 }, 0)
        .to('.pc', { x: (i) => [-1, 1, -1, 1][i] * (mobile ? 160 : 420), y: (i) => [-1, -1, 1, 1][i] * 260, rotate: (i) => [-30, 24, -18, 30][i], scale: 0.7, ease: 'power2.in', duration: 0.8 }, 0)
        .to('.float-chip', { scale: 0, opacity: 0, duration: 0.4 }, 0)
        .to('.scroll-ind', { opacity: 0, duration: 0.15 }, 0)
        .to('.hero-sphere', { opacity: 1, duration: 0.2 }, 0.8)
        .from('.hero-sphere .ico', { rotate: -180, scale: 0.3, duration: 0.2 }, 0.8)
    })
    mm.add(MQ.reduce, () => {
      gsap.set('.hero-stage', { clipPath: 'none' })
    })
  })

  // Mouse depth parallax (desktop only)
  useEffect(() => {
    if (isTouch()) return
    const els = gsap.utils.toArray<HTMLElement>('[data-depth]', root.current)
    const setters = els.map((el) => ({
      d: +el.dataset.depth!,
      x: gsap.quickTo(el, 'xPercent', { duration: 1.2, ease: 'power3.out' }),
      y: gsap.quickTo(el, 'yPercent', { duration: 1.2, ease: 'power3.out' }),
    }))
    const move = (e: PointerEvent) => {
      const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5
      setters.forEach((s) => { s.x(-nx * s.d * 0.6); s.y(-ny * s.d * 0.6) })
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])

  return (
    <section className="hero-pin" ref={root} aria-label="Intro">
      <div className="hero-stage">
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />

        <div className="hero-layer">
          {CARDS.map((c) => (
            <div key={c.cls} className={`pc ${c.cls}`}>
              <div data-depth={c.d} style={{ display: 'grid', gap: 3 }}>
                <i style={{ background: CAT_TINT[c.cat - 1] }}><CatIcon id={c.cat} size={30} /></i>
                <b>{c.name}</b>
                <span>{c.meta}</span>
                <em className="vchip" style={{ fontStyle: 'normal' }}><SealCheckIcon size={13} weight="fill" />ID verified</em>
              </div>
            </div>
          ))}
          {CHIPS.map(({ cls, t, I, d }) => (
            <div key={cls} className={`float-chip ${cls}`}>
              <span className="chip dark" data-depth={d}><I size={15} weight="fill" />{t}</span>
            </div>
          ))}
        </div>

        <div className="hero-copy">
          <p className="eyebrow"><span className="dot" />Pakistan’s peer-to-peer rental marketplace</p>
          <h1 className="hero-h1">
            <span className="ln"><span className="ln-in">Need something?</span></span>
            <span className="ln"><em className="ln-in">Just Rent It!</em></span>
          </h1>
          <p className="hero-sub">
            <span className="brand serif" style={{ fontSize: '1.2em' }}>
              <span className="m" style={{ display: 'inline-grid', width: '1.1em', height: '1.1em', borderRadius: '50%', background: '#1E4D3A', placeItems: 'center', verticalAlign: 'middle', marginRight: 6 }}><Mark size={14} /></span>
            </span>
            Borrow from verified neighbours.{' '}
            <span className="rotator"><span className="rail" style={{ display: 'block' }}><span>Rent.</span><span>Share.</span><span>Save.</span><span>Rent.</span></span></span>
            <br />Because buying isn’t the only option.
          </p>
          <div className="hero-ctas">
            <Magnetic><Link to="/browse" className="btn" data-cursor="Go">Start browsing <ArrowRightIcon size={18} weight="bold" /></Link></Magnetic>
            <Magnetic><Link to="/list" className="btn ghost"><PlusCircleIcon size={18} weight="fill" />List an item</Link></Magnetic>
          </div>
        </div>

        <div className="scroll-ind"><span className="mouse" />Scroll</div>
      </div>

      <div className="hero-sphere">
        <span className="glow" />
        <span className="ico"><Mark size={40} color="#1E4D3A" spin /></span>
      </div>
    </section>
  )
}
