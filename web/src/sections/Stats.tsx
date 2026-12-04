import { useRef } from 'react'
import { gsap, useGsap, prefersReduced } from '../lib/motion'
import { useListings } from '../lib/useListings'

const BASE = [
  { v: 4, suf: '', p: 'categories, from drills to drones' },
  { v: 48, suf: 'h', p: 'window to report damage after return' },
  { v: 100, suf: '%', p: 'of owners and renters ID-verified (CNIC or NUST card)' },
]

/** Odometer: each digit is a column of 0–9 that rolls to its value. */
function Odo({ value, suffix }: { value: number; suffix: string }) {
  const digits = String(value).split('')
  return (
    <div className="odo" aria-label={`${value}${suffix}`}>
      {digits.map((d, i) => (
        <span className="col" key={i} data-d={d} aria-hidden>
          {Array.from({ length: 10 }, (_, k) => <span key={k}>{k}</span>)}
        </span>
      ))}
      <span className="suf" aria-hidden>{suffix}</span>
    </div>
  )
}

export default function Stats() {
  const root = useRef<HTMLElement>(null)
  const { items, real, ready } = useListings()
  // the live count only appears once there are real listings
  const STATS = real ? [{ v: items.length, suf: '', p: `item${items.length === 1 ? '' : 's'} listed by NUST students right now` }, ...BASE] : BASE
  useGsap(root, () => {
    const cols = gsap.utils.toArray<HTMLElement>('.odo .col')
    if (prefersReduced()) {
      cols.forEach((c) => gsap.set(c, { yPercent: -10 * +c.dataset.d! }))
      return
    }
    cols.forEach((c, i) => {
      gsap.to(c, {
        yPercent: -10 * +c.dataset.d!, duration: 2 + (i % 3) * 0.3, ease: 'expo.out', delay: (i % 3) * 0.08,
        scrollTrigger: { trigger: c, start: 'top 85%', toggleActions: 'play none none reverse' },
      })
    })
    gsap.to('.ring-bg', { rotate: 120, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true } })
    gsap.from('.stat', { borderTopColor: 'rgba(30,77,58,0)', y: 40, stagger: 0.1, duration: 1, scrollTrigger: { trigger: '.stats-grid', start: 'top 85%' } })
  }, [ready, STATS.length])
  return (
    <section className="stats" ref={root}>
      <span className="ring-bg" />
      <div className="wrap">
        <p className="eyebrow">By the numbers</p>
        <h2 className="sec-h">Small numbers,<br /><em>big difference.</em></h2>
        <div className="stats-grid">
          {STATS.map((s) => (
            <div className="stat" key={s.p}>
              <Odo value={s.v} suffix={s.suf} />
              <p>{s.p}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
