import { Link } from 'react-router-dom'
import { motion, MotionConfig, type Variants } from 'motion/react'
import {
  ArrowRightIcon, PlusCircleIcon, SealCheckIcon, HandCoinsIcon, ArrowCounterClockwiseIcon, MapPinIcon,
  PackageIcon, KeyIcon, RecycleIcon, IdentificationCardIcon, LockKeyIcon, CameraIcon, ScalesIcon,
} from '@phosphor-icons/react'
import { CATEGORIES } from '../lib/demo'
import { pkr } from '../lib/format'
import { useListings } from '../lib/useListings'
import { CatIcon, CAT_TINT } from '../components/ui'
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

/** Phone layout: one column, short sections, swipeable listings. Desktop keeps the full scroll story. */
export default function MobileLanding({ ready }: { ready: boolean }) {
  const { items, real } = useListings()
  const recent = [...items].sort((a, b) => +!!b.photos[0] - +!!a.photos[0]).slice(0, 8)
  const count = (id: number) => items.filter((i) => i.category_id === id).length

  return (
    <MotionConfig reducedMotion="user">
      <main className="m-land">
        {/* ---------- hero ---------- */}
        <section className="m-hero">
          <span className="blob b1" /><span className="blob b2" />
          <motion.div className="m-hero-in" initial="hide" animate={ready ? 'show' : 'hide'}>
            <motion.p className="eyebrow m-eyebrow" variants={rise} custom={0}><span className="dot" />NUST’s peer-to-peer rental marketplace</motion.p>
            <h1 className="m-h1">
              <motion.span variants={rise} custom={1}>Need something?</motion.span>
              <motion.em variants={rise} custom={2}>Just Rent It!</motion.em>
            </h1>
            <motion.p className="m-sub" variants={rise} custom={3}>
              Borrow from your fellow NUST students. Because buying isn’t the only option.
            </motion.p>
            <motion.div className="m-ctas" variants={rise} custom={4}>
              <Link to="/browse" className="btn">Browse <ArrowRightIcon size={18} weight="bold" /></Link>
              <Link to="/list" className="btn ghost"><PlusCircleIcon size={18} weight="fill" />List</Link>
            </motion.div>
            <motion.ul className="m-perks" variants={rise} custom={5}>
              <li><SealCheckIcon size={16} weight="fill" />ID verified</li>
              <li><HandCoinsIcon size={16} weight="fill" />Pay at pickup</li>
              <li><ArrowCounterClockwiseIcon size={16} weight="fill" />Deposit back</li>
            </motion.ul>
          </motion.div>
        </section>

        {/* ---------- listings strip ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}>
            <h2>{real ? <>Recently <em>listed</em></> : <>Popular <em>picks</em></>}</h2>
            <Link to="/browse" className="m-link">See all <ArrowRightIcon size={14} weight="bold" /></Link>
          </motion.div>
          <div className="m-strip">
            {recent.map((it, i) => (
              <motion.div key={it.id} variants={rise} custom={i} {...inView}>
                <Link to={`/browse?item=${it.id}`} className="m-card">
                  <div className="m-card-tile" style={{ background: CAT_TINT[(it.category_id - 1) % 4] }}>
                    {it.photos[0] ? <img src={it.photos[0]} alt="" loading="lazy" /> : <CatIcon id={it.category_id} size={40} />}
                  </div>
                  <b>{it.title}</b>
                  <span className="m-card-meta">
                    <span>{pkr(it.price_per_day)}<small>/day</small></span>
                    <span><MapPinIcon size={12} weight="fill" />{it.area}</span>
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ---------- categories ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>Browse by <em>category</em></h2></motion.div>
          <div className="m-cats">
            {CATEGORIES.map((c, i) => (
              <motion.div key={c.id} variants={rise} custom={i} {...inView} whileTap={{ scale: 0.96 }}>
                <Link to={`/browse?cat=${c.id}`} className="m-cat" style={{ background: CAT_TINT[c.id - 1] }}>
                  <span className="m-cat-ic"><CatIcon id={c.id} size={26} /></span>
                  <b>{c.name}</b>
                  {real && <small>{count(c.id) || 'No'} item{count(c.id) === 1 ? '' : 's'}</small>}
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ---------- how ---------- */}
        <section className="m-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>How it <em>works</em></h2></motion.div>
          <ol className="m-steps">
            {STEPS.map(({ I, t, p }, i) => (
              <motion.li key={t} variants={rise} custom={i} {...inView}>
                <span className="m-step-ic"><I size={22} weight="fill" /></span>
                <div><b>{i + 1}. {t}</b><p>{p}</p></div>
              </motion.li>
            ))}
          </ol>
        </section>

        {/* ---------- trust ---------- */}
        <section className="m-sec m-trust-sec">
          <motion.div className="m-head" variants={rise} {...inView}><h2>Safe for <em>both sides</em></h2></motion.div>
          <div className="m-trust">
            {TRUST.map(({ I, t, p }, i) => (
              <motion.div key={t} className="m-tcard" variants={rise} custom={i} {...inView}>
                <I size={24} weight="fill" />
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
