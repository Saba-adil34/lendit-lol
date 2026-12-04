import { useRef } from 'react'
import { WrenchIcon, TentIcon, CameraIcon } from '@phosphor-icons/react'
import { gsap, SplitText, useGsap, MQ } from '../lib/motion'
import { Mark } from '../components/ui'

/** Concept: the paragraph "assembles" word by word as you scroll; inline icon pills pop into place. */
export default function Manifesto() {
  const root = useRef<HTMLElement>(null)
  useGsap(root, () => {
    const mm = gsap.matchMedia()
    mm.add(`${MQ.desktop}, ${MQ.mobile}`, () => {
      const split = new SplitText('.big', { type: 'words', wordsClass: 'w' })
      gsap.fromTo(
        split.words,
        { opacity: 0.12, y: 14, filter: 'blur(4px)' },
        {
          opacity: 1, y: 0, filter: 'blur(0px)', stagger: 0.08, ease: 'none',
          scrollTrigger: { trigger: '.big', start: 'top 80%', end: 'bottom 45%', scrub: true },
        },
      )
      gsap.from('.ipill', {
        scale: 0, rotate: -90, stagger: 0.3, ease: 'back.out(2)',
        scrollTrigger: { trigger: '.big', start: 'top 70%', end: 'center 50%', scrub: true },
      })
      gsap.from('.sig', { x: -40, opacity: 0, scrollTrigger: { trigger: '.sig', start: 'top 90%', end: 'top 60%', scrub: true } })
      return () => split.revert()
    })
  })
  return (
    <section className="manifesto on-dark" ref={root}>
      <div className="wrap">
        <p className="eyebrow">Smart renting, simplified</p>
        <p className="big">
          The drill <span className="ipill"><WrenchIcon size="0.5em" weight="fill" color="#1E4D3A" /></span> you used twice. The tent{' '}
          <span className="ipill"><TentIcon size="0.5em" weight="fill" color="#1E4D3A" /></span> from one trip. The camera{' '}
          <span className="ipill"><CameraIcon size="0.5em" weight="fill" color="#1E4D3A" /></span> in a drawer. Lendit turns the things you{' '}
          <span className="hl">rarely use</span> into the things your fellow students <span className="hl">need right now.</span>
        </p>
        <div className="sig"><Mark size={26} color="#C9D6BC" /> Rent · Share · Save</div>
      </div>
    </section>
  )
}
