import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, MotionConfig, type Variants } from 'motion/react'
import {
  ArrowRightIcon, PlusCircleIcon, SealCheckIcon, HandCoinsIcon, ArrowCounterClockwiseIcon,
  PackageIcon, KeyIcon, RecycleIcon, IdentificationCardIcon, LockKeyIcon, CameraIcon, ScalesIcon,
} from '@phosphor-icons/react'
import { CATEGORIES } from '../lib/demo'
import { useListings } from '../lib/useListings'
import { CatIcon, CAT_TINT } from '../components/ui'
import { CoverFlow, DrawSteps, ScrollWords, SplitLine, SwipeDeck, useHeroExit } from './MobileFx'
import Stats from './Stats'
import Waitlist from './Waitlist'

const rise: Variants = {
  hide: { opacity: 0, y: 26 },
  show: (i: number = 0) => ({ opacity: 1, y: 0, transition: { type: 'spring', stiffness: 220, damping: 26, delay: i * 0.06 } }),
}
const inView = { initial: 'hide', whileInView: 'show', viewport: { once: true, amount: 0.25 } } as const

const STEPS = [
  { I: PackageIcon, t: 'List it', p: 'Photos, a daily price and a deposit.' },
  { I: KeyIcon, t: 'Rent it', p: 'Pick dates, the lender confirms.' },
  { I: RecycleIcon, t: 'Return it', p: 'Both sides confirm, deposit comes back.' },
]
const TRUST = [
  { I: IdentificationCardIcon, t: 'ID verified', p: 'CNIC or NUST card + live selfie' },
  { I: LockKeyIcon, t: 'Every step logged', p: 'Requested → returned' },
  { I: CameraIcon, t: 'Condition photos', p: 'At handover and return' },
  { I: ScalesIcon, t: 'Fair disputes', p: '48h to report damage' },
]

/** Phone layout: one column, short sections, motion that reacts to touch and scroll. */
export default function MobileLanding({ ready }: { ready: boolean }) {
  const { items, real } = useListings()
  const sorted = [...items].sort((a, b) => +!!b.photos[0] - +!!a.photos[0])
  const count = (id: number) => items.filter((i) => i.category_id === id).length
  const hero = useRef<HTMLElement>(null)
  const exit = useHeroExit(hero)

  return (
    <MotionConfig reducedMotion="user">
      <main className="m-land">
        {/* ---------- hero ---------- */}
        <section className="m-hero" ref={hero}>
          <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
          <motion.div className="m-hero-in" style={{ y: exit.y, opacity: exit.opacity, scale: exit.scale }} initial="hide" animate={ready ? 'show' : 'hide'}>
            <motion.p className="eyebrow m-eyebrow" variants={rise} custom={0}><span className="dot" />NUST’s peer-to-peer rental marketplace</motion.p>
            <h1 className="m-h1">
              <SplitLine text="Need something?" play={ready} delay={0.1} />
              <SplitLine text="Just Rent It!" play={ready} delay={0.45} em />
            </h1>
            <motion.p className="m-sub" variants={rise} custom={6}>
              Borrow from your fellow NUST students. Because buying isn’t the only option.
            </motion.p>
            <motion.div className="m-ctas" variants={rise} custom={7}>
              <motion.span whileTap={{ scale: 0.94 }}><Link to="/browse" className="btn">Browse <ArrowRightIcon size={18} weight="bold" /></Link></motion.span>
              <motion.span whileTap={{ scale: 0.94 }}><Link to="/list" className="btn ghost"><PlusCircleIcon size={18} weight="fill" />List</Link></motion.span>
            </motion.div>
          </motion.div>
          <motion.div style={{ y: exit.deckY, rotate: exit.deckRotate }}>
            <SwipeDeck items={sorted.slice(0, 6)} play={ready} />
          </motion.div>
          <motion.ul className="m-perks" initial="hide" animate={ready ? 'show' : 'hide'} variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 1 } } }}>
            {[[SealCheckIcon, 'ID verified'], [HandCoinsIcon, 'Pay at pickup'], [ArrowCounterClockwiseIcon, 'Deposit back']].map(([I, t]) => {
              const Ico = I as typeof SealCheckIcon
              return <motion.li key={t as string} variants={{ hide: { opacity: 0, scale: 0.6 }, show: { opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 400, damping: 18 } } }}><Ico size={16} weight="fill" />{t as string}</motion.li>
            })}
          </motion.ul>
        </section>

        {/* ---------- manifesto: words light up as you scroll ---------- */}
        <section className="m-manifesto on-dark">
          <p className="eyebrow">Smart renting, simplified</p>
          <ScrollWords
            text="The drill you used twice. The tent from one trip. Lend them to fellow students who need them right now."
            accent={['twice', 'trip', 'right', 'now']}
          />
        </section>

        {/* ---------- listings: cover-flow swipe ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}>
            <h2>{real ? <>Recently <em>listed</em></> : <>Popular <em>picks</em></>}</h2>
            <Link to="/browse" className="m-link">See all <ArrowRightIcon size={14} weight="bold" /></Link>
          </motion.div>
          <CoverFlow items={sorted.slice(0, 10)} />
        </section>

        {/* ---------- categories: tiles flip up into place ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>Browse by <em>category</em></h2></motion.div>
          <div className="m-cats">
            {CATEGORIES.map((c, i) => (
              <motion.div key={c.id} style={{ transformPerspective: 700, transformOrigin: '50% 100%' }}
                initial={{ rotateX: -80, opacity: 0, y: 30 }} whileInView={{ rotateX: 0, opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }}
                transition={{ type: 'spring', stiffness: 160, damping: 18, delay: (i % 2) * 0.1 + Math.floor(i / 2) * 0.12 }}
                whileTap={{ scale: 0.94 }}>
                <Link to={`/browse?cat=${c.id}`} className="m-cat" style={{ background: CAT_TINT[c.id - 1] }}>
                  <motion.span className="m-cat-ic" whileTap={{ rotate: [0, -14, 12, -6, 0] }} animate={{ y: [0, -4, 0] }} transition={{ y: { repeat: Infinity, duration: 3, delay: i * 0.4 } }}>
                    <CatIcon id={c.id} size={26} />
                  </motion.span>
                  <b>{c.name}</b>
                  {real && <small>{count(c.id) || 'No'} item{count(c.id) === 1 ? '' : 's'}</small>}
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ---------- how: line draws with scroll ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>How it <em>works</em></h2></motion.div>
          <DrawSteps steps={STEPS} />
        </section>

        {/* ---------- trust: cards flip in like they're being dealt ---------- */}
        <section className="m-sec m-trust-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>Safe for <em>both sides</em></h2></motion.div>
          <div className="m-trust">
            {TRUST.map(({ I, t, p }, i) => (
              <motion.div key={t} className="m-tcard" style={{ transformPerspective: 800 }}
                initial={{ rotateY: i % 2 ? -90 : 90, opacity: 0 }} whileInView={{ rotateY: 0, opacity: 1 }} viewport={{ once: true, amount: 0.5 }}
                transition={{ type: 'spring', stiffness: 140, damping: 16, delay: i * 0.09 }} whileTap={{ scale: 0.95, rotate: i % 2 ? 2 : -2 }}>
                <motion.span initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 400, damping: 12, delay: 0.3 + i * 0.09 }}>
                  <I size={24} weight="fill" />
                </motion.span>
                <b>{t}</b>
                <small>{p}</small>
              </motion.div>
            ))}
          </div>
        </section>

        <Stats />
        <Waitlist />
      </main>
    </MotionConfig>
  )
}
