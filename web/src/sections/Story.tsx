import { useEffect, useRef, useState } from 'react'
import { WrenchIcon, LaptopIcon, BackpackIcon, HeadphonesIcon, CameraIcon, TentIcon, LadderIcon, ImageIcon, SealCheckIcon } from '@phosphor-icons/react'
import { gsap, ScrollTrigger, useGsap, MQ } from '../lib/motion'
import { Mark } from '../components/ui'

/* The six scenes of her "30-second story", rebuilt as a pinned horizontal journey. */
const SCENES = [
  {
    h: <>Need something <em>once?</em></>, s: 'Buying a drill you will use twice? There is a smarter way.',
    v: <div className="tiles">{[WrenchIcon, LaptopIcon, BackpackIcon, HeadphonesIcon].map((I, k) => <i key={k}><I size={56} weight="fill" color="#1E4D3A" /></i>)}</div>,
  },
  {
    h: <>Got something you <em>don’t need</em> right now?</>, s: 'Your camera, tent and ladder could be earning.',
    v: (
      <div className="earn">
        <div className="core">Idle<br />→ income</div>
        <span className="orb"><CameraIcon size={34} weight="fill" color="#1E4D3A" /></span>
        <span className="orb"><TentIcon size={34} weight="fill" color="#1E4D3A" /></span>
        <span className="orb"><LadderIcon size={34} weight="fill" color="#1E4D3A" /></span>
        <span className="coin">+Rs 540</span><span className="coin">+Rs 300</span><span className="coin">+Rs 780</span>
      </div>
    ),
  },
  {
    h: <>List it in <em>minutes.</em></>, s: 'Photos, a daily price, a refundable deposit. Done.',
    v: (
      <div className="mock">
        <div className="ph"><ImageIcon size={48} weight="fill" color="#1E4D3A" /></div>
        <b className="serif" style={{ fontSize: 26 }}>Cordless drill</b>
        <div className="r"><span>Price / day</span><b>Rs 300</b></div>
        <div className="r"><span>Deposit</span><b>Rs 1,500</b></div>
        <div className="r"><span>Pickup</span><b>F-7</b></div>
        <div className="r" style={{ border: 0 }}><span>Status</span><b style={{ color: '#B88A56' }}>Live</b></div>
      </div>
    ),
  },
  {
    h: <>Everyone is <em>verified.</em></>, s: 'CNIC check and a live selfie before any booking.',
    v: (
      <div className="scan">
        <div>
          <span className="vc vchip" style={{ fontSize: 16, padding: '6px 16px', display: 'inline-flex' }}><SealCheckIcon size={18} weight="fill" />Verified</span>
          <code>•••••-•••••••-7</code>
        </div>
      </div>
    ),
  },
  {
    h: <>Your money <em>stays safe.</em></>, s: 'Every step is logged: held, handed over, returned, released.',
    v: <div className="esc">{['Held', 'Handed over', 'Returned', 'Released'].map((t, i) => <span key={t}><b>{i + 1}</b>{t}</span>)}</div>,
  },
  {
    h: <>Just <em>Rent It!</em></>, s: 'Rent · Share · Save. Because buying isn’t the only option.',
    v: <div className="finale"><Mark size={110} /></div>,
  },
]

/** Concept: vertical scroll drives a horizontal film strip; each scene triggers its own staged micro-animation. */
export default function Story() {
  const root = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [dot, setDot] = useState(0)

  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add(MQ.desktop, () => {
      const panels = gsap.utils.toArray<HTMLElement>('.panel-s')
      const dist = () => track.current!.scrollWidth - innerWidth
      const strip = gsap.to(track.current, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true },
      })
      gsap.to('.story-progress i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: () => '+=' + dist(), scrub: true } })
      panels.forEach((p) => {
        ScrollTrigger.create({ trigger: p, containerAnimation: strip, start: 'left 70%', end: 'right 20%', toggleClass: 'in' })
        // heading drifts slower than the strip → depth
        gsap.fromTo(p.querySelector('.txt'), { x: 120 }, { x: -60, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: strip, start: 'left right', end: 'right left', scrub: true } })
        gsap.fromTo(p.querySelector('.vis'), { x: 220, rotate: 4 }, { x: -120, rotate: -2, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: strip, start: 'left right', end: 'right left', scrub: true } })
      })
    })
    mm.add(MQ.reduce, () => gsap.utils.toArray<HTMLElement>('.panel-s').forEach((p) => p.classList.add('in')))
  })

  // Mobile: native swipe strip, scenes animate as they snap into view
  useEffect(() => {
    if (window.innerWidth > 820) return
    const panels = [...track.current!.querySelectorAll<HTMLElement>('.panel-s')]
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); setDot(panels.indexOf(e.target as HTMLElement)) }
      }),
      { root: track.current, threshold: 0.6 },
    )
    panels.forEach((p) => io.observe(p))
    return () => io.disconnect()
  }, [])

  return (
    <section className="story" ref={root} id="story" aria-label="The Lendit story">
      <div className="story-top wrap">
        <span className="eyebrow">The Lendit story</span>
        <span className="eyebrow">Scroll →</span>
      </div>
      <div className="story-track" ref={track}>
        {SCENES.map((sc, i) => (
          <article className="panel-s" key={i}>
            <div className="txt">
              <span className="num">0{i + 1} / 06</span>
              <h4>{sc.h}</h4>
              <small>{sc.s}</small>
            </div>
            <div className="vis">{sc.v}</div>
          </article>
        ))}
      </div>
      <div className="story-dots">{SCENES.map((_, i) => <i key={i} className={i === dot ? 'on' : ''} />)}</div>
      <div className="story-progress"><i /></div>
    </section>
  )
}
