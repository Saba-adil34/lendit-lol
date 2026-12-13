import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { MapPinIcon, SealCheckIcon, HandSwipeLeftIcon } from '@phosphor-icons/react'
import { pkr } from '../lib/format'
import type { Item } from '../lib/types'
import { CatIcon, CAT_TINT } from '../components/ui'

/* ---------- headline: letters rise one by one through a mask ---------- */
export function SplitLine({ text, delay = 0, play, em = false }: { text: string; delay?: number; play: boolean; em?: boolean }) {
  const Tag = em ? motion.em : motion.span
  return (
    <Tag className="m-line" aria-label={text} initial="hide" animate={play ? 'show' : 'hide'}
      variants={{ show: { transition: { staggerChildren: 0.028, delayChildren: delay } } }}>
      {text.split('').map((ch, i) => (
        <span key={i} className="m-ch-mask" aria-hidden>
          <motion.span className="m-ch" variants={{
            hide: { y: '110%', rotate: 8 },
            show: { y: '0%', rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } },
          }}>{ch === ' ' ? ' ' : ch}</motion.span>
        </span>
      ))}
    </Tag>
  )
}

/* ---------- hero deck: flick the top card away, the next one springs up ---------- */
export function SwipeDeck({ items, play }: { items: Item[]; play: boolean }) {
  const [order, setOrder] = useState(items.map((_, i) => i))
  const [hint, setHint] = useState(true)
  const touched = useRef(false)
  useEffect(() => setOrder(items.map((_, i) => i)), [items])
  const next = () => setOrder((o) => [...o.slice(1), o[0]])

  // shuffle by itself until the user plays with it
  useEffect(() => {
    if (!play || items.length < 2) return
    const t = setInterval(() => { if (!touched.current) next() }, 3200)
    return () => clearInterval(t)
  }, [play, items.length])

  if (!items.length) return null
  const visible = order.slice(0, 3)
  return (
    <div className="deck" aria-label="Featured items">
      <AnimatePresence initial={false}>
        {visible.map((idx, depth) => (
          <DeckCard key={items[idx].id} item={items[idx]} depth={depth} play={play}
            onThrow={() => { touched.current = true; setHint(false); next() }} />
        )).reverse()}
      </AnimatePresence>
      <AnimatePresence>
        {hint && play && (
          <motion.span className="deck-hint" initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -10, 0] }} exit={{ opacity: 0 }}
            transition={{ x: { repeat: Infinity, duration: 1.6 }, opacity: { delay: 1.4 } }}>
            <HandSwipeLeftIcon size={16} weight="fill" /> swipe
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

function DeckCard({ item, depth, play, onThrow }: { item: Item; depth: number; play: boolean; onThrow: () => void }) {
  const nav = useNavigate()
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-18, 18])
  const likeO = useTransform(x, [-120, -30, 30, 120], [1, 0, 0, 1])
  const dragged = useRef(false)
  const top = depth === 0
  return (
    <motion.div
      className="deck-card"
      style={{ x: top ? x : 0, rotate: top ? rotate : 0, zIndex: 10 - depth }}
      initial={{ scale: 0.8, y: 60, opacity: 0 }}
      animate={play ? { scale: 1 - depth * 0.06, y: depth * 16, opacity: 1 - depth * 0.15, rotate: top ? undefined : (depth % 2 ? -4 : 4) } : {}}
      exit={{ x: x.get() < 0 ? -420 : 420, opacity: 0, rotate: x.get() < 0 ? -30 : 30, transition: { duration: 0.35 } }}
      transition={{ type: 'spring', stiffness: 300, damping: 28, delay: play && depth ? 0.08 * depth : 0 }}
      drag={top ? 'x' : false}
      dragSnapToOrigin
      dragElastic={0.9}
      onDragStart={() => { dragged.current = true }}
      onDragEnd={(_, i) => {
        if (Math.abs(i.offset.x) > 90 || Math.abs(i.velocity.x) > 500) onThrow()
        setTimeout(() => { dragged.current = false }, 50)
      }}
      onTap={() => { if (top && !dragged.current) nav(`/browse?item=${item.id}`) }}
      whileTap={top ? { scale: 0.98 } : undefined}
    >
      <div className="deck-tile" style={{ background: CAT_TINT[(item.category_id - 1) % 4] }}>
        {item.photos[0] ? <img src={item.photos[0]} alt="" draggable={false} /> : <CatIcon id={item.category_id} size={64} />}
        {top && <motion.span className="deck-badge" style={{ opacity: likeO }}>Next</motion.span>}
      </div>
      <div className="deck-info">
        <b>{item.title}</b>
        <span>{pkr(item.price_per_day)}<small>/day</small> · <MapPinIcon size={12} weight="fill" />{item.area}</span>
      </div>
      {item.owner_verified && <span className="vchip deck-v"><SealCheckIcon size={12} weight="fill" />Verified</span>}
    </motion.div>
  )
}

/* ---------- cover-flow row: cards tilt and shrink away from the centre as you swipe ---------- */
export function CoverFlow({ items }: { items: Item[] }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div className="m-strip cf" ref={ref}>
      {items.map((it) => <CoverCard key={it.id} item={it} container={ref} />)}
    </div>
  )
}

function CoverCard({ item, container }: { item: Item; container: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const { scrollXProgress } = useScroll({ container, target: ref, axis: 'x', offset: ['start end', 'end start'] })
  const rotateY = useTransform(scrollXProgress, [0, 0.5, 1], [28, 0, -28])
  const scale = useTransform(scrollXProgress, [0, 0.5, 1], [0.86, 1, 0.86])
  const opacity = useTransform(scrollXProgress, [0, 0.35, 0.65, 1], [0.55, 1, 1, 0.55])
  return (
    <motion.div style={{ rotateY, scale, opacity }} initial={{ y: 40, opacity: 0 }} whileInView={{ y: 0 }} viewport={{ once: true }}
      transition={{ type: 'spring', stiffness: 200, damping: 22 }}>
      <Link ref={ref} to={`/browse?item=${item.id}`} className="m-card">
        <div className="m-card-tile" style={{ background: CAT_TINT[(item.category_id - 1) % 4] }}>
          {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <CatIcon id={item.category_id} size={40} />}
        </div>
        <b>{item.title}</b>
        <span className="m-card-meta">
          <span>{pkr(item.price_per_day)}<small>/day</small></span>
          <span><MapPinIcon size={12} weight="fill" />{item.area}</span>
        </span>
      </Link>
    </motion.div>
  )
}

/* ---------- words light up with scroll ---------- */
export function ScrollWords({ text, accent = [] }: { text: string; accent?: string[] }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 45%'] })
  const words = text.split(' ')
  return (
    <p ref={ref} className="m-words">
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} accent={accent.includes(w.replace(/[.,]/g, ''))}>{w}</Word>
      ))}
    </p>
  )
}
function Word({ children, progress, range, accent }: { children: ReactNode; progress: MotionValue<number>; range: [number, number]; accent: boolean }) {
  const opacity = useTransform(progress, range, [0.14, 1])
  const y = useTransform(progress, range, [8, 0])
  return <motion.span style={{ opacity, y }} className={accent ? 'hl' : ''}>{children} </motion.span>
}

/* ---------- a line that draws itself as you scroll, lighting each step ---------- */
export function DrawSteps({ steps }: { steps: { I: React.ElementType; t: string; p: string }[] }) {
  const ref = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  const line = useSpring(scrollYProgress, { stiffness: 120, damping: 24 })
  return (
    <ol className="m-steps drawn" ref={ref}>
      <span className="m-rail"><motion.span style={{ scaleY: line }} /></span>
      {steps.map(({ I, t, p }, i) => <Step key={t} I={I} t={t} p={p} i={i} n={steps.length} progress={scrollYProgress} />)}
    </ol>
  )
}
function Step({ I, t, p, i, n, progress }: { I: React.ElementType; t: string; p: string; i: number; n: number; progress: MotionValue<number> }) {
  const at = i / (n - 1 || 1)
  const lit = useTransform(progress, [Math.max(0, at - 0.12), at], [0, 1])
  const bg = useTransform(lit, [0, 1], ['#ECE4D3', '#1E4D3A'])
  const fg = useTransform(lit, [0, 1], ['#1E4D3A', '#F5EFE3'])
  const scale = useTransform(lit, [0, 0.6, 1], [0.85, 1.15, 1])
  return (
    <motion.li initial={{ x: 40, opacity: 0 }} whileInView={{ x: 0, opacity: 1 }} viewport={{ once: true, amount: 0.6 }}
      transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
      <motion.span className="m-step-ic" style={{ background: bg, color: fg, scale }}><I size={22} weight="fill" /></motion.span>
      <div><b>{t}</b><p>{p}</p></div>
    </motion.li>
  )
}

/* ---------- hero parallax: content lifts and fades as you scroll away ---------- */
export function useHeroExit(ref: React.RefObject<HTMLElement | null>) {
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  return {
    y: useTransform(scrollYProgress, [0, 1], [0, -80]),
    opacity: useTransform(scrollYProgress, [0, 0.8], [1, 0]),
    scale: useTransform(scrollYProgress, [0, 1], [1, 0.94]),
    deckY: useTransform(scrollYProgress, [0, 1], [0, 60]),
    deckRotate: useTransform(scrollYProgress, [0, 1], [0, -6]),
  }
}
