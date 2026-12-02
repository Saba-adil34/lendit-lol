import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { EnvelopeSimpleIcon, ArrowRightIcon, CircleNotchIcon, IdentificationCardIcon, SealCheckIcon, ClockIcon, SignOutIcon, UploadSimpleIcon, CheckIcon, XIcon, ShieldCheckIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CNIC_RE, PHONE_RE } from '../lib/format'
import type { KycSubmission } from '../lib/types'
import { Camera } from '../components/Camera'
import { Empty, Mark } from '../components/ui'
import { useApp } from '../context/App'

const slide = {
  enter: (d: number) => ({ x: d * 60, opacity: 0, filter: 'blur(6px)' }),
  center: { x: 0, opacity: 1, filter: 'blur(0px)' },
  exit: (d: number) => ({ x: d * -60, opacity: 0, filter: 'blur(6px)' }),
}

/* =================== Sign in (email one-time code) =================== */
export function SignIn() {
  const { refresh, toast } = useApp()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState(['', '', '', '', '', ''])
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const boxes = useRef<(HTMLInputElement | null)[]>([])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return toast('Enter a valid email', true)
    setBusy(true)
    try { await api.sendCode(email, params.get('next') || '/verify'); setStep('code') } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) }
  }
  const verify = async (digits: string[]) => {
    setBusy(true)
    try {
      await api.verifyCode(email, digits.join(''))
      await refresh(); toast('Signed in')
      nav(params.get('next') || '/verify')
    } catch (e) { toast((e as Error).message, true); setCode(['', '', '', '', '', '']); boxes.current[0]?.focus() } finally { setBusy(false) }
  }
  const type = (i: number, v: string) => {
    const d = v.replace(/\D/g, '')
    if (d.length > 1) { // pasted full code
      const all = d.slice(0, 6).split('')
      const next = [...all, ...Array(6 - all.length).fill('')]
      setCode(next); if (all.length === 6) verify(next); return
    }
    const next = [...code]; next[i] = d; setCode(next)
    if (d && i < 5) boxes.current[i + 1]?.focus()
    if (next.every(Boolean)) verify(next)
  }

  return (
    <main className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="panel" style={{ width: 'min(440px, calc(100% - 40px))', overflow: 'hidden' }}>
        <motion.div initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}
          style={{ width: 64, height: 64, borderRadius: '50%', background: '#1E4D3A', display: 'grid', placeItems: 'center', marginBottom: 20 }}>
          <Mark size={32} />
        </motion.div>
        <AnimatePresence mode="wait" custom={step === 'code' ? 1 : -1}>
          {step === 'email' ? (
            <motion.form key="e" onSubmit={send} variants={slide} custom={-1} initial="enter" animate="center" exit="exit">
              <h1 style={{ fontSize: 42, marginBottom: 8 }}>Welcome to <em>LendIt</em></h1>
              <p className="muted" style={{ marginBottom: 22 }}>We’ll email you a sign-in link. No passwords.</p>
              <div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
              <button className="btn block" disabled={busy}>{busy ? <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} /> : <EnvelopeSimpleIcon size={18} weight="fill" />}Send sign-in link</button>
              {api.DEMO && <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>Demo mode: any email and any 6 digits work.</p>}
            </motion.form>
          ) : (
            <motion.div key="c" variants={slide} custom={1} initial="enter" animate="center" exit="exit">
              <h1 style={{ fontSize: 42, marginBottom: 8 }}>Check your <em>inbox</em></h1>
              {api.DEMO ? (
                <>
                  <p className="muted" style={{ marginBottom: 22 }}>Demo mode: enter any 6 digits.</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
                    {code.map((c, i) => (
                      <motion.input key={i} autoFocus={i === 0} ref={(el) => { boxes.current[i] = el }} className="input" inputMode="numeric" aria-label={`Digit ${i + 1}`}
                        value={c} onChange={(e) => type(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !c && i) boxes.current[i - 1]?.focus() }}
                        style={{ textAlign: 'center', fontSize: 24, padding: '14px 0' }}
                        animate={{ scale: c ? [1, 1.12, 1] : 1, borderColor: c ? '#1E4D3A' : 'rgba(30,77,58,.14)' }} />
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ display: 'grid', gap: 14 }}>
                  <p className="muted">We sent a sign-in link to <b>{email}</b>.</p>
                  <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
                    <li>Open the email from LendIt / Supabase (check spam too).</li>
                    <li>Click the link <b>on this device</b>.</li>
                    <li>You’ll come back here signed in. You can close this tab.</li>
                  </ol>
                  <button className="btn sage sm" style={{ justifySelf: 'start' }} disabled={busy}
                    onClick={async () => { setBusy(true); try { await api.sendCode(email, params.get('next') || '/verify'); toast('Sent again') } catch (e) { toast((e as Error).message, true) } finally { setBusy(false) } }}>
                    <EnvelopeSimpleIcon size={16} weight="fill" />Resend link
                  </button>
                </div>
              )}
              <button className="btn ghost sm" style={{ marginTop: 18 }} onClick={() => setStep('email')}>Use another email</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  )
}

/* =================== Verify (KYC) =================== */
export function Verify() {
  const { user, profile, refresh, toast } = useApp()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [f, setF] = useState({ full_name: '', phone: '', area: '', cnic: '', consent: false })
  const [front, setFront] = useState<File | null>(null)
  const [back, setBack] = useState<File | null>(null)
  const [selfie, setSelfie] = useState<Blob | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (profile) setF((x) => ({ ...x, full_name: x.full_name || profile.full_name, phone: x.phone || profile.phone, area: x.area || profile.area })) }, [profile])

  if (!user) return <main className="page"><div className="wrap"><Empty icon={<IdentificationCardIcon size={42} weight="fill" />} title="Sign in first"><Link className="btn" to="/signin?next=/verify">Sign in</Link></Empty></div></main>

  const out = async () => { await api.signOut(); await refresh(); nav('/') }
  const head = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
      <span className="muted" style={{ fontSize: 14 }}>{user.email}</span>
      <button className="btn ghost sm" onClick={out}><SignOutIcon size={16} weight="fill" />Sign out</button>
    </div>
  )

  if (profile?.kyc_status === 'verified' || profile?.kyc_status === 'pending') {
    const ok = profile.kyc_status === 'verified'
    return (
      <main className="page"><div className="wrap" style={{ maxWidth: 560 }}>{head}
        <Empty icon={ok ? <SealCheckIcon size={44} weight="fill" /> : <ClockIcon size={44} weight="fill" />} title={ok ? 'You’re verified' : 'Under review'}>
          <p className="muted">{ok ? `CNIC •••••-•••••••-${profile.cnic_last4?.slice(-1)} · you can rent and list.` : 'An admin is checking your CNIC and selfie. This usually takes a few hours.'}</p>
          {ok && <div style={{ display: 'flex', gap: 10 }}><Link className="btn" to="/browse">Browse</Link><Link className="btn ghost" to="/list">List an item</Link></div>}
        </Empty>
      </div></main>
    )
  }

  const go = (n: number) => { setErr(''); setDir(n > step ? 1 : -1); setStep(n) }
  const next0 = () => {
    if (!f.consent) return setErr('Please give consent to continue.')
    if (f.full_name.trim().length < 3) return setErr('Enter your full name as on your CNIC.')
    if (!PHONE_RE.test(f.phone)) return setErr('Phone must look like 03xx-xxxxxxx.')
    go(1)
  }
  const next1 = () => {
    if (!CNIC_RE.test(f.cnic)) return setErr('CNIC must be 13 digits: #####-#######-#')
    if (!front || !back) return setErr('Upload the front and back of your CNIC.')
    if (front.size > 8e6 || back.size > 8e6) return setErr('Max 8MB per image.')
    go(2)
  }
  const submit = async () => {
    if (!selfie) return setErr('Take a selfie first.')
    setBusy(true)
    try { await api.submitKyc({ ...f, front: front!, back: back!, selfie }); await refresh(); toast(api.DEMO ? 'Verified (demo)' : 'Submitted for review') } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const cnicMask = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 13)
    return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-')
  }
  const why = <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>We ask for ID so every owner and renter is real. Images are private, only reviewers can see them, and you can ask us to delete them.</p>

  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 560 }}>
        {head}
        <div className="steps" style={{ marginBottom: 18 }}>{['Details', 'CNIC', 'Selfie'].map((s, i) => <span key={s} className={i <= step ? 'd' : ''}>{i + 1} · {s}</span>)}</div>
        <div className="panel" style={{ overflow: 'hidden' }}>
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit" transition={{ type: 'spring', stiffness: 300, damping: 30 }}>
              {step === 0 && <>
                <h2 style={{ fontSize: 40, marginBottom: 18 }}>Verify <em>once</em></h2>
                <div className="field"><label htmlFor="n">Full name (as on CNIC)</label><input id="n" className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
                <div className="field"><label htmlFor="p">Phone</label><input id="p" className="input" inputMode="tel" placeholder="03xx-xxxxxxx" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
                <div className="field"><label htmlFor="a">Area</label><input id="a" className="input" placeholder="F-7, G-11, DHA…" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></div>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '6px 0 4px' }}><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />I consent to ID and camera capture</label>
                {why}
                <p className="err">{err}</p>
                <button className="btn block" onClick={next0}>Next <ArrowRightIcon size={18} weight="bold" /></button>
              </>}
              {step === 1 && <>
                <h2 style={{ fontSize: 40, marginBottom: 18 }}>Your <em>CNIC</em></h2>
                <div className="field"><label htmlFor="c">CNIC number</label><input id="c" className="input" inputMode="numeric" placeholder="#####-#######-#" value={f.cnic} onChange={(e) => setF({ ...f, cnic: cnicMask(e.target.value) })} /></div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {([['Front', front, setFront], ['Back', back, setBack]] as const).map(([l, v, set]) => (
                    <label key={l} className="panel" style={{ padding: 0, cursor: 'pointer', aspectRatio: '1.58', display: 'grid', placeItems: 'center', overflow: 'hidden', borderStyle: 'dashed' }}>
                      {v ? <img src={URL.createObjectURL(v)} alt={l} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ display: 'grid', placeItems: 'center', gap: 6 }}><UploadSimpleIcon size={26} weight="fill" />{l}</span>}
                      <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => set(e.target.files?.[0] ?? null)} />
                    </label>
                  ))}
                </div>
                {why}
                <p className="err">{err}</p>
                <div style={{ display: 'flex', gap: 10 }}><button className="btn ghost" onClick={() => go(0)}>Back</button><button className="btn block" onClick={next1}>Next <ArrowRightIcon size={18} weight="bold" /></button></div>
              </>}
              {step === 2 && <>
                <h2 style={{ fontSize: 40, marginBottom: 8 }}>Live <em>selfie</em></h2>
                <p className="muted" style={{ marginBottom: 18 }}>Face the camera in good light. We match it to your CNIC photo.</p>
                <Camera facing="user" onShot={(b) => setSelfie(b)} />
                <p className="err">{err}</p>
                <div style={{ display: 'flex', gap: 10 }}><button className="btn ghost" onClick={() => go(1)}>Back</button>
                  <button className="btn block" onClick={submit} disabled={busy}>{busy ? <CircleNotchIcon size={18} className="mark-spin" style={{ animationDuration: '.8s' }} /> : <ShieldCheckIcon size={18} weight="fill" />}Submit</button></div>
              </>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </main>
  )
}

/* =================== Admin: KYC review queue =================== */
export function Admin() {
  const { profile, toast } = useApp()
  const [rows, setRows] = useState<(KycSubmission & { urls: string[] })[] | null>(null)
  const load = () => api.pendingKyc().then(setRows).catch((e) => toast(e.message, true))
  useEffect(() => { if (profile?.is_admin) load() }, [profile]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!profile?.is_admin) return <main className="page"><div className="wrap"><Empty icon={<ShieldCheckIcon size={42} weight="fill" />} title="Admins only" /></div></main>
  const act = async (id: string, ok: boolean) => {
    try { await api.reviewKyc(id, ok, ok ? '' : 'Photos unclear, please resubmit'); toast(ok ? 'Approved' : 'Rejected'); load() } catch (e) { toast((e as Error).message, true) }
  }
  return (
    <main className="page"><div className="wrap">
      <div className="page-head"><div><p className="eyebrow">Admin</p><h1>KYC <em>queue</em></h1></div></div>
      {api.DEMO && <p className="muted">Demo mode auto-approves KYC. Connect Supabase to see real submissions.</p>}
      {rows?.length === 0 && <Empty icon={<SealCheckIcon size={42} weight="fill" />} title="All caught up" />}
      <div style={{ display: 'grid', gap: 14 }}>
        <AnimatePresence>
          {rows?.map((r) => (
            <motion.div key={r.id} layout className="panel" exit={{ opacity: 0, x: 80 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div><h3 style={{ fontSize: 24 }}>{r.full_name}</h3><p className="muted">{r.phone} · CNIC ends {r.cnic_last4} · {new Date(r.created_at).toLocaleString()}</p></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn sm" onClick={() => act(r.id, true)}><CheckIcon size={16} weight="bold" />Approve</button>
                  <button className="btn sm ghost" onClick={() => act(r.id, false)}><XIcon size={16} weight="bold" />Reject</button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 14 }}>
                {r.urls.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt={['CNIC front', 'CNIC back', 'Selfie'][i]} style={{ borderRadius: 14, aspectRatio: '1', objectFit: 'cover', width: '100%' }} /></a>)}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div></main>
  )
}
