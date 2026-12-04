import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRightIcon } from '@phosphor-icons/react'
import { gsap, useGsap, MQ, isTouch } from '../lib/motion'
import { CATEGORIES } from '../lib/demo'
import { useListings } from '../lib/useListings'
import { CatIcon, CAT_TINT } from '../components/ui'

/** Concept: four cards start as a shuffled deck in the centre and deal themselves out; on mobile they become a swipe carousel. */
export default function Categories() {
  const root = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const [drag, setDrag] = useState<{ left: number; right: number } | null>(null)
  const moved = useRef(false)
  const { items, real } = useListings()

  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add(MQ.desktop, () => {
      const cards = gsap.utils.toArray<HTMLElement>('.cat')
      const box = row.current!.getBoundingClientRect()
      gsap.from(cards, {
        x: (_i, el: HTMLElement) => box.left + box.width / 2 - (el.getBoundingClientRect().left + el.offsetWidth / 2),
        y: 80, rotate: (i) => [-9, 4, -3, 8][i], scale: 0.82,
        duration: 1.3, ease: 'expo.out', stagger: { each: 0.08, from: 'end' },
        scrollTrigger: { trigger: row.current, start: 'top 80%', toggleActions: 'play none none reverse' },
      })
      gsap.from('.cats h2 .w', { yPercent: 110, stagger: 0.06, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.cats h2', start: 'top 85%' } })
    })
    mm.add(MQ.mobile, () => {
      gsap.from('.cat', { y: 60, opacity: 0, stagger: 0.1, duration: 0.9, scrollTrigger: { trigger: row.current, start: 'top 85%' } })
    })
  })

  useEffect(() => {
    const calc = () => {
      if (window.innerWidth > 820) return setDrag(null)
      const over = row.current!.scrollWidth - viewport.current!.clientWidth + 40
      setDrag({ left: -Math.max(0, over), right: 0 })
    }
    calc()
    addEventListener('resize', calc)
    return () => removeEventListener('resize', calc)
  }, [])

  const tilt = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isTouch()) return
    const el = e.currentTarget, r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
    el.style.setProperty('--mx', px * 100 + '%')
    el.style.setProperty('--my', py * 100 + '%')
    gsap.to(el, { rotateY: (px - 0.5) * 16, rotateX: -(py - 0.5) * 16, duration: 0.5, ease: 'power3.out' })
  }
  const untilt = (e: React.PointerEvent<HTMLButtonElement>) => gsap.to(e.currentTarget, { rotateX: 0, rotateY: 0, duration: 0.9, ease: 'elastic.out(1,0.45)' })

  return (
    <section className="cats" ref={root} id="categories">
      <div className="wrap">
        <p className="eyebrow">Browse</p>
        <h2 className="sec-h" style={{ overflow: 'hidden' }}>
          {'What would you like to'.split(' ').map((w, i) => <span key={i} className="w" style={{ display: 'inline-block', marginRight: '0.25em' }}>{w}</span>)}
          <span className="w" style={{ display: 'inline-block' }}><em>rent?</em></span>
        </h2>
        <div className="cats-viewport" ref={viewport}>
          <motion.div
            className="cats-row"
            ref={row}
            drag={drag ? 'x' : false}
            dragConstraints={drag ?? undefined}
            dragElastic={0.12}
            dragTransition={{ bounceStiffness: 300, bounceDamping: 30 }}
            onDragStart={() => { moved.current = true }}
            onDragEnd={() => setTimeout(() => { moved.current = false }, 60)}
          >
            {CATEGORIES.map((c) => {
              const inCat = items.filter((i) => i.category_id === c.id)
              const names = inCat.length ? inCat.slice(0, 4).map((i) => i.title) : real ? ['Nothing listed yet', 'Be the first to list one'] : []
              return (
                <button
                  key={c.id}
                  className="cat"
                  style={{ background: CAT_TINT[c.id - 1] }}
                  data-cursor={drag ? 'Drag' : 'Open'}
                  onPointerMove={tilt}
                  onPointerLeave={untilt}
                  onClick={() => { if (!moved.current) nav(`/browse?cat=${c.id}`) }}
                >
                  <span className="shine" />
                  <div>
                    <div className="big-ic"><CatIcon id={c.id} size={50} /></div>
                    <h3>{c.name}</h3>
                    <ul>{names.map((n) => <li key={n}>{n}</li>)}</ul>
                  </div>
                  <div className="go">Explore <span className="arr"><ArrowRightIcon size={20} weight="bold" /></span></div>
                </button>
              )
            })}
          </motion.div>
        </div>
      </div>
    </section>
  )
}
