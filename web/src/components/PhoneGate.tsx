import { useState } from 'react'
import { motion } from 'motion/react'
import { PhoneIcon, CircleNotchIcon, SignOutIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { PHONE_RE } from '../lib/format'
import { useApp } from '../context/App'

/** Blocks the whole app after the first Google sign-in until a phone number is saved. */
export function PhoneGate() {
  const { profile, refresh, toast, user } = useApp()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const p = phone.trim()
    if (name.trim().length < 3) return setErr('Enter your full name.')
    if (!PHONE_RE.test(p)) return setErr('Phone must look like 03xx-xxxxxxx.')
    setBusy(true); setErr('')
    try { await api.updateProfile({ full_name: name.trim(), phone: p }); await refresh(); toast('Welcome to LendIt') }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 140, background: 'rgba(13,38,27,.55)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', padding: 20 }} data-lenis-prevent>
      <motion.form onSubmit={save} className="panel" style={{ width: 'min(440px, 100%)' }}
        initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        <div style={{ width: 60, height: 60, borderRadius: 20, background: '#C9D6BC', display: 'grid', placeItems: 'center', marginBottom: 16 }}>
          <PhoneIcon size={30} weight="fill" color="#1E4D3A" />
        </div>
        <h2 style={{ fontSize: 36, marginBottom: 6 }}>One last <em>thing</em></h2>
        <p className="muted" style={{ marginBottom: 18 }}>A phone number is required so owners and renters can reach each other for pickup.</p>
        <div className="field"><label htmlFor="pg-n">Full name</label><input id="pg-n" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        <div className="field"><label htmlFor="pg-p">Phone (required)</label><input id="pg-p" className="input" inputMode="tel" autoComplete="tel" placeholder="03xx-xxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus /></div>
        <p className="err">{err}</p>
        <button className="btn block" disabled={busy}>{busy && <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} />}Continue</button>
        <button type="button" className="btn ghost sm" style={{ marginTop: 12 }} onClick={async () => { await api.signOut(); await refresh() }}>
          <SignOutIcon size={16} weight="fill" />Sign out ({user?.email})
        </button>
      </motion.form>
    </div>
  )
}
