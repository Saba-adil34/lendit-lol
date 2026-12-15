import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Lenis from 'lenis'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { gsap, ScrollTrigger, prefersReduced } from '../lib/motion'
import * as api from '../lib/api'
import type { Profile } from '../lib/types'

interface Toast { id: number; text: string; bad?: boolean }
interface Ctx {
  user: { id: string; email: string } | null
  profile: Profile | null
  ready: boolean
  refresh: () => Promise<void>
  toast: (text: string, bad?: boolean) => void
  lockScroll: (on: boolean) => void
  scrollTop: () => void
}
const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Ctx['user']>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const lenis = useRef<Lenis | null>(null)

  const refresh = useCallback(async () => {
    try {
      const u = await api.currentUser()
      setUser(u)
      setProfile(u ? await api.getProfile() : null)
    } catch (e) {
      // Network or auth hiccup: keep the app usable rather than throwing an unhandled rejection.
      console.error('[LendIt] could not load your account', e)
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    refresh()
    return api.onAuthChange(refresh)
  }, [refresh])

  // Smooth scroll, driven by GSAP's ticker so ScrollTrigger and Lenis share one frame loop.
  useEffect(() => {
    if (prefersReduced()) return
    const l = new Lenis({ duration: 1.15, smoothWheel: true, touchMultiplier: 1.4 })
    lenis.current = l
    l.on('scroll', ScrollTrigger.update)
    const tick = (t: number) => l.raf(t * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      l.destroy()
      lenis.current = null
    }
  }, [])

  const toast = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random()
    // same message twice in a row → don't stack duplicates; keep at most 3 on screen
    setToasts((t) => (t.some((x) => x.text === text) ? t : [...t, { id, text, bad }].slice(-3)))
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 5200 : 3600)
  }, [])

  const lockScroll = useCallback((on: boolean) => {
    if (lenis.current) {
      if (on) lenis.current.stop()
      else lenis.current.start()
    }
    document.documentElement.style.overflow = on ? 'hidden' : ''
  }, [])

  const scrollTop = useCallback(() => {
    if (lenis.current) lenis.current.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }, [])

  return (
    <AppCtx.Provider value={{ user, profile, ready, refresh, toast, lockScroll, scrollTop }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              className={`toast ${t.bad ? 'bad' : ''}`}
              initial={{ opacity: 0, y: 24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            >
              {t.bad ? <WarningCircleIcon size={20} weight="fill" /> : <CheckCircleIcon size={20} weight="fill" />}
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppCtx.Provider>
  )
}
