import { useRef } from 'react'
import { PackageIcon, KeyIcon, RecycleIcon } from '@phosphor-icons/react'
import { gsap, useGsap, MQ } from '../lib/motion'

const STEPS = [
  { I: PackageIcon, t: 'List it', p: 'Add photos, a daily price and a deposit. Your idle drill starts earning.' },
  { I: KeyIcon, t: 'Rent it', p: 'Pick dates, pass a quick Live Check, and the owner confirms. No paperwork.' },
  { I: RecycleIcon, t: 'Save', p: 'Return it, both sides confirm with photos, the deposit comes back. Earn points.' },
]

/** Concept: a dotted route draws itself with scroll progress; each step lights up as the line reaches it. */
export default function How() {
  const root = useRef<HTMLElement>(null)
  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add({ d: MQ.desktop, m: MQ.mobile }, (c) => {
      const path = root.current!.querySelector<SVGPathElement>(c.conditions?.d ? '.how-svg.h .draw' : '.how-svg.v .draw')!
      const len = path.getTotalLength()
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len })
      const nodes = gsap.utils.toArray<HTMLElement>('.node')
      const marks = [0.02, 0.5, 0.97]
      gsap.to(path, {
        strokeDashoffset: 0, ease: 'none',
        scrollTrigger: {
          trigger: '.how-board', start: 'top 75%', end: 'bottom 55%', scrub: 0.5,
          onUpdate: (st) => nodes.forEach((n, i) => n.classList.toggle('lit', st.progress >= marks[i])),
        },
      })
      nodes.forEach((n) => {
        gsap.from(n.querySelectorAll('h3, p, .n'), {
          y: 30, opacity: 0, stagger: 0.08, duration: 0.9,
          scrollTrigger: { trigger: n, start: 'top 85%', toggleActions: 'play none none reverse' },
        })
      })
    })
    mm.add(MQ.reduce, () => {
      gsap.utils.toArray<HTMLElement>('.node').forEach((n) => n.classList.add('lit'))
    })
  })
  return (
    <section className="how" ref={root} id="how">
      <div className="wrap">
        <div className="how-head">
          <h2 className="sec-h">Three steps.<br /><em>Zero clutter.</em></h2>
          <p>Every rental runs on the same route: listed, verified, handed over, returned. Nothing gets lost on the way.</p>
        </div>
        <div className="how-board">
          <svg className="how-svg h" viewBox="0 0 1000 460" preserveAspectRatio="none" aria-hidden>
            <path className="base" d="M160 285 C 300 285, 330 140, 500 138 S 700 285, 840 285" />
            <path className="draw" d="M160 285 C 300 285, 330 140, 500 138 S 700 285, 840 285" />
          </svg>
          <svg className="how-svg v" viewBox="0 0 100 760" preserveAspectRatio="none" aria-hidden>
            <path className="base" d="M50 47 C 50 200, 10 250, 50 313 S 50 520, 50 579" />
            <path className="draw" d="M50 47 C 50 200, 10 250, 50 313 S 50 520, 50 579" />
          </svg>
          {STEPS.map(({ I, t, p }, i) => (
            <div key={t} className={`node n${i + 1}`}>
              <div className="ic"><I size={36} weight="fill" /></div>
              <span className="n">0{i + 1}</span>
              <h3>{t}</h3>
              <p>{p}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
