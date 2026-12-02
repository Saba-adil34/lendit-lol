import { useRef } from 'react'
import { IdentificationCardIcon, LockKeyIcon, CameraIcon, ScalesIcon, SealCheckIcon, ImageIcon } from '@phosphor-icons/react'
import { gsap, useGsap, MQ } from '../lib/motion'

const CARDS = [
  {
    I: IdentificationCardIcon, t: 'ID + Live Check', p: 'CNIC and a live selfie for every owner and renter. CNIC numbers are always masked, images stay private.',
    art: (
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: 120, height: 120, borderRadius: '50%', background: 'rgba(245,239,227,.15)', display: 'grid', placeItems: 'center', margin: '0 auto 16px' }}>
          <SealCheckIcon size={64} weight="fill" color="#C9D6BC" />
        </div>
        <code style={{ fontSize: 22, letterSpacing: '.08em' }}>•••••-•••••••-7</code>
      </div>
    ),
  },
  {
    I: LockKeyIcon, t: 'Escrow stages', p: 'Requested, accepted, handed over, returned, completed. Every step is logged against both accounts.',
    art: (
      <div className="steps" style={{ flexDirection: 'column', gap: 10 }}>
        {['Requested', 'Accepted', 'Handed over', 'Returned', 'Completed'].map((s, i) => (
          <span key={s} className={i < 3 ? 'd' : ''} style={{ fontSize: 16, padding: '8px 18px' }}>{s}</span>
        ))}
      </div>
    ),
  },
  {
    I: CameraIcon, t: 'Condition photos', p: 'Timestamped photos at handover and return, stored privately with the booking. No he-said-she-said.',
    art: (
      <div className="polaroids">
        <div><i><ImageIcon size={40} weight="fill" color="#1E4D3A" /></i>Handover · 10:42</div>
        <div><i><ImageIcon size={40} weight="fill" color="#1E4D3A" /></i>Return · 18:05</div>
      </div>
    ),
  },
  {
    I: ScalesIcon, t: 'Fair disputes', p: '48 hours to report damage. An AI summary of both sides’ photos goes to a human admin who decides.',
    art: <div className="hourglass">48h</div>,
  },
]

/** Concept: cards stack on top of each other; the one underneath recedes (scale + dim) as the next slides over it. */
export default function Trust() {
  const root = useRef<HTMLElement>(null)
  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add(`${MQ.desktop}, ${MQ.mobile}`, () => {
      const cards = gsap.utils.toArray<HTMLElement>('.tcard')
      cards.forEach((card, i) => {
        if (i === cards.length - 1) return
        gsap.to(card, {
          scale: 0.9 + i * 0.02, filter: 'brightness(0.82)', ease: 'none',
          scrollTrigger: { trigger: cards[i + 1], start: 'top bottom', end: 'top 20%', scrub: true },
        })
      })
      cards.forEach((card) => {
        gsap.from(card.querySelector('.art'), {
          clipPath: 'inset(50% 50% 50% 50% round 28px)', ease: 'none',
          scrollTrigger: { trigger: card, start: 'top 85%', end: 'top 35%', scrub: true },
        })
      })
    })
  })
  return (
    <section className="trust" ref={root} id="trust">
      <div className="wrap">
        <p className="eyebrow">Built on trust</p>
        <h2 className="sec-h">Safe for <em>both sides.</em></h2>
        <div className="stack">
          {CARDS.map(({ I, t, p, art }, i) => (
            <article key={t} className={`tcard t${i + 1}`} style={{ ['--i' as string]: i }}>
              <div>
                <div className="ic"><I size={34} weight="fill" /></div>
                <h3>{t}</h3>
                <p>{p}</p>
              </div>
              <div className="art">{art}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
