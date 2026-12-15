import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AppProvider, useApp } from './context/App'
import { Cursor } from './components/ui'
import { Footer, Nav, Preloader, TabBar } from './components/Chrome'
import Landing from './pages/Landing'
import { ScrollTrigger } from './lib/motion'
import { DEMO } from './lib/api'
import { PhoneGate } from './components/PhoneGate'
import { ErrorBoundary } from './components/ErrorBoundary'

const Browse = lazy(() => import('./pages/Browse'))
const Rentals = lazy(() => import('./pages/Rentals'))
const ListItem = lazy(() => import('./pages/ListItem'))
const SignIn = lazy(() => import('./pages/Account').then((m) => ({ default: m.SignIn })))
const Verify = lazy(() => import('./pages/Account').then((m) => ({ default: m.Verify })))
const Admin = lazy(() => import('./pages/Account').then((m) => ({ default: m.Admin })))
const NotFound = lazy(() => import('./pages/NotFound'))

const TITLES: Record<string, string> = {
  '/': 'LendIt · Rent from fellow NUST students',
  '/browse': 'Browse items · LendIt',
  '/rentals': 'Your rentals · LendIt',
  '/list': 'List an item · LendIt',
  '/signin': 'Sign in · LendIt',
  '/verify': 'Verify your ID · LendIt',
  '/admin': 'Admin · LendIt',
}

/** Page transition: a forest panel wipes up, the new page rises out from under it. */
function Page({ children }: { children: React.ReactNode }) {
  return (
    <>
      <motion.div
        aria-hidden
        style={{ position: 'fixed', inset: 0, background: '#1E4D3A', zIndex: 150, transformOrigin: '50% 0%', pointerEvents: 'none' }}
        initial={{ scaleY: 1 }}
        animate={{ scaleY: 0, transition: { duration: 0.7, ease: [0.76, 0, 0.24, 1], delay: 0.05 } }}
        exit={{ scaleY: 0 }}
      />
      <motion.div
        id="main"
        tabIndex={-1}
        style={{ outline: 'none' }}
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1, transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.25 } }}
        exit={{ y: -30, opacity: 0, transition: { duration: 0.3 } }}
      >
        {children}
      </motion.div>
    </>
  )
}

function Shell() {
  const loc = useLocation()
  const { scrollTop, user, profile } = useApp()
  const [booted, setBooted] = useState(() => loc.pathname !== '/' || sessionStorage.getItem('lendit-pre') === '1')
  const done = useCallback(() => { sessionStorage.setItem('lendit-pre', '1'); setBooted(true) }, [])

  useEffect(() => {
    document.title = TITLES[loc.pathname] ?? 'Page not found · LendIt'
  }, [loc.pathname])

  useEffect(() => {
    scrollTop()
    const t = setTimeout(() => ScrollTrigger.refresh(), 900)
    return () => clearTimeout(t)
  }, [loc.pathname, scrollTop])

  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      {!booted && <Preloader onDone={done} />}
      <Nav />
      {DEMO && (
        <div className="chip demo-badge" title="No Supabase keys found. Data stays in this browser.">Demo mode</div>
      )}
      <AnimatePresence mode="wait">
        <Page key={loc.pathname}>
          <ErrorBoundary resetKey={loc.pathname}>
          <Suspense fallback={<div className="page" aria-busy="true" />}>
            <Routes location={loc}>
              <Route path="/" element={<Landing ready={booted} />} />
              <Route path="/browse" element={<Browse />} />
              <Route path="/rentals" element={<Rentals />} />
              <Route path="/list" element={<ListItem />} />
              <Route path="/signin" element={<SignIn />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
          <Footer />
        </Page>
      </AnimatePresence>
      {user && profile && !profile.phone && <PhoneGate />}
      <TabBar />
      <Cursor />
      <div className="grain" aria-hidden />
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
