import { useEffect } from 'react'
import Hero from '../sections/Hero'
import Manifesto from '../sections/Manifesto'
import How from '../sections/How'
import Story from '../sections/Story'
import Categories from '../sections/Categories'
import Trust from '../sections/Trust'
import Stats from '../sections/Stats'
import Waitlist from '../sections/Waitlist'
import { ScrollTrigger } from '../lib/motion'

export default function Landing({ ready }: { ready: boolean }) {
  // Fonts change text metrics → recompute pin/scrub positions once they load.
  useEffect(() => {
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    const t = setTimeout(() => ScrollTrigger.refresh(), 600)
    return () => clearTimeout(t)
  }, [])
  return (
    <main>
      <Hero start={ready} />
      <Manifesto />
      <How />
      <Story />
      <Categories />
      <Trust />
      <Stats />
      <Waitlist />
    </main>
  )
}
