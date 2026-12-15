import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRightIcon, WarningCircleIcon, IdentificationCardIcon, SealCheckIcon, ClockIcon, SignOutIcon, UploadSimpleIcon, CheckIcon, XIcon, ShieldCheckIcon } from '@phosphor-icons/react'
import * as api from '../lib/api'
import { CNIC_RE, MAX_IMAGE_BYTES, NUST_RE, PHONE_RE } from '../lib/format'
import { useObjectUrl } from '../lib/useObjectUrl'
import type { IdType, KycSubmission } from '../lib/types'
import { Camera } from '../components/Camera'
import { Empty, ErrorState, Mark, Spinner } from '../components/ui'
import { useApp } from '../context/App'

const slide = {
  enter: (d: number) => ({ x: d * 60, opacity: 0, filter: 'blur(6px)' }),
  center: { x: 0, opacity: 1, filter: 'blur(0px)' },
  exit: (d: number) => ({ x: d * -60, opacity: 0, filter: 'blur(6px)' }),
}

/* =================== Sign in (Google only) =================== */
const GoogleG = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

export function SignIn() {
  const { user, refresh, toast } = useApp()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const raw = params.get('next') || '/verify'
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/verify'

  useEffect(() => { if (user) nav(next, { replace: true }) }, [user, next, nav])

  const go = async () => {
    setBusy(true)
    try {
      await api.signInWithGoogle(next)
      if (api.DEMO) { await refresh(); toast('Signed in (demo)'); nav(next) }
      // real mode: the browser is now leaving for Google
    } catch (e) { toast((e as Error).message, true); setBusy(false) }
  }

  return (
    <main className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <motion.div className="panel" style={{ width: 'min(440px, calc(100% - 40px))', textAlign: 'center' }}
        initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
        <motion.div initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}
          style={{ width: 64, height: 64, borderRadius: '50%', background: '#1E4D3A', display: 'grid', placeItems: 'center', margin: '0 auto 20px' }}>
          <Mark size={32} />
        </motion.div>
        <h1 style={{ fontSize: 42, marginBottom: 8 }}>Welcome to <em>LendIt</em></h1>
        <p className="muted" style={{ marginBottom: 26 }}>One tap with your Google account. No passwords, no codes.</p>
        <motion.button className="btn block" onClick={go} disabled={busy} whileTap={{ scale: 0.97 }}
          style={{ ['--bg' as string]: '#fff', ['--fg' as string]: '#1E4D3A', boxShadow: 'inset 0 0 0 1.5px rgba(30,77,58,.2)' }}>
          {busy ? <Spinner size={20} /> : <GoogleG />}
          Continue with Google
        </motion.button>
        <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>
          {api.DEMO ? 'Demo mode: signs you in locally.' : 'By continuing you agree to verify your ID before renting or listing.'}
        </p>
      </motion.div>
    </main>
  )
}

/* =================== Verify (KYC) =================== */
function CardSlot({ label, file, onPick }: { label: string; file: File | null; onPick: (f: File | null) => void }) {
  const url = useObjectUrl(file)
  return (
    <label className="panel card-slot">
      {url ? <img src={url} alt={`ID ${label.toLowerCase()}`} /> : <span><UploadSimpleIcon size={26} weight="fill" />{label}</span>}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
    </label>
  )
}

export function Verify() {
  const { user, profile, refresh, toast } = useApp()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [f, setF] = useState({ full_name: '', phone: '', area: '', id_type: 'cnic' as IdType, id_number: '', consent: false })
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
          <p className="muted">{ok
            ? `${profile.id_type === 'nust' ? `NUST ID ••••${profile.cnic_last4 ?? ''}` : `CNIC •••••-•••••••-${profile.cnic_last4?.slice(-1) ?? ''}`} · you can rent and list.`
            : 'An admin is checking your ID card and selfie. This usually takes a few hours.'}</p>
          {ok && <div style={{ display: 'flex', gap: 10 }}><Link className="btn" to="/browse">Browse</Link><Link className="btn ghost" to="/list">List an item</Link></div>}
        </Empty>
      </div></main>
    )
  }

  const go = (n: number) => { setErr(''); setDir(n > step ? 1 : -1); setStep(n) }
  const next0 = () => {
    if (!f.consent) return setErr('Please give consent to continue.')
    if (f.full_name.trim().length < 3) return setErr('Enter your full name as on your ID card.')
    if (!PHONE_RE.test(f.phone)) return setErr('Phone must look like 03xx-xxxxxxx.')
    go(1)
  }
  const next1 = () => {
    if (f.id_type === 'cnic' && !CNIC_RE.test(f.id_number)) return setErr('CNIC must be 13 digits: #####-#######-#')
    if (f.id_type === 'nust' && !NUST_RE.test(f.id_number)) return setErr('Enter the registration / CMS number printed on your NUST card (5–8 digits).')
    if (!front || !back) return setErr('Upload the front and back of your card.')
    if (front.size > MAX_IMAGE_BYTES || back.size > MAX_IMAGE_BYTES) return setErr('Max 8 MB per image.')
    go(2)
  }
  const submit = async () => {
    if (!selfie) return setErr('Take a selfie first.')
    setBusy(true)
    try { await api.submitKyc({ ...f, front: front!, back: back!, selfie }); await refresh(); toast(api.DEMO ? 'Verified (demo)' : 'Submitted for review') } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const nustMask = (v: string) => v.replace(/\D/g, '').slice(0, 8)
  const cnicMask = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 13)
    return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-')
  }
  const why = <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>We ask for ID so every owner and renter is real. Images are private, only reviewers can see them, and you can ask us to delete them.</p>

  return (
    <main className="page">
      <div className="wrap" style={{ maxWidth: 560 }}>
        {head}
        {profile?.kyc_status === 'rejected' && (
          <div className="notice bad" role="alert"><WarningCircleIcon size={18} weight="fill" />Your last verification wasn’t approved, usually because a photo was blurry or didn’t match. Please submit again with clear, well-lit photos.</div>
        )}
        <div className="steps" style={{ marginBottom: 18 }}>{['Details', 'ID card', 'Selfie'].map((s, i) => <span key={s} className={i <= step ? 'd' : ''}>{i + 1} · {s}</span>)}</div>
        <div className="panel" style={{ overflow: 'hidden' }}>
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit" transition={{ type: 'spring', stiffness: 300, damping: 30 }}>
              {step === 0 && <>
                <h2 style={{ fontSize: 40, marginBottom: 18 }}>Verify <em>once</em></h2>
                <div className="field"><label htmlFor="n">Full name (as on CNIC)</label><input id="n" className="input" autoComplete="name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
                <div className="field"><label htmlFor="p">Phone (required)</label><input id="p" className="input" inputMode="tel" autoComplete="tel" placeholder="03xx-xxxxxxx" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
                <div className="field"><label htmlFor="a">Area</label><input id="a" className="input" placeholder="F-7, G-11, DHA…" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></div>
                <label className="check"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />I consent to ID and camera capture</label>
                {why}
                <p className="err" role="alert">{err}</p>
                <button className="btn block" onClick={next0}>Next <ArrowRightIcon size={18} weight="bold" /></button>
              </>}
              {step === 1 && <>
                <h2 style={{ fontSize: 40, marginBottom: 18 }}>Your <em>ID card</em></h2>
                <div role="radiogroup" aria-label="ID type" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 5, borderRadius: 999, background: '#ECE4D3', marginBottom: 16, position: 'relative' }}>
                  {([['cnic', 'CNIC'], ['nust', 'NUST student card']] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={f.id_type === v} onClick={() => { setF({ ...f, id_type: v, id_number: '' }); setErr('') }}
                      style={{ position: 'relative', padding: '10px 8px', borderRadius: 999, fontWeight: 500, fontSize: 15, color: f.id_type === v ? '#F5EFE3' : '#1E4D3A', zIndex: 1 }}>
                      {f.id_type === v && <motion.span layoutId="idtype-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} style={{ position: 'absolute', inset: 0, borderRadius: 999, background: '#1E4D3A', zIndex: -1 }} />}
                      {l}
                    </button>
                  ))}
                </div>
                {f.id_type === 'cnic' ? (
                  <div className="field"><label htmlFor="c">CNIC number</label><input id="c" className="input" inputMode="numeric" placeholder="#####-#######-#" value={f.id_number} onChange={(e) => setF({ ...f, id_number: cnicMask(e.target.value) })} /></div>
                ) : (
                  <div className="field"><label htmlFor="c">Registration / CMS number</label><input id="c" className="input" inputMode="numeric" placeholder="e.g. 412345" value={f.id_number} onChange={(e) => setF({ ...f, id_number: nustMask(e.target.value) })} /></div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <CardSlot label="Front" file={front} onPick={setFront} />
                  <CardSlot label="Back" file={back} onPick={setBack} />
                </div>
                {why}
                <p className="err" role="alert">{err}</p>
                <div style={{ display: 'flex', gap: 10 }}><button className="btn ghost" onClick={() => go(0)}>Back</button><button className="btn block" onClick={next1}>Next <ArrowRightIcon size={18} weight="bold" /></button></div>
              </>}
              {step === 2 && <>
                <h2 style={{ fontSize: 40, marginBottom: 8 }}>Live <em>selfie</em></h2>
                <p className="muted" style={{ marginBottom: 18 }}>Face the camera in good light. We match it to the photo on your card.</p>
                <Camera facing="user" onShot={(b) => setSelfie(b)} />
                <p className="err" role="alert">{err}</p>
                <div style={{ display: 'flex', gap: 10 }}><button className="btn ghost" onClick={() => go(1)}>Back</button>
                  <button className="btn block" onClick={submit} disabled={busy}>{busy ? <Spinner /> : <ShieldCheckIcon size={18} weight="fill" />}Submit</button></div>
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
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const load = useCallback(() => api.pendingKyc().then((r) => { setRows(r); setError('') }).catch((e) => setError((e as Error).message)), [])
  useEffect(() => { if (profile?.is_admin) load() }, [profile?.is_admin, load])
  if (!profile?.is_admin) return <main className="page"><div className="wrap"><Empty icon={<ShieldCheckIcon size={42} weight="fill" />} title="Admins only"><Link className="btn ghost" to="/">Go home</Link></Empty></div></main>
  const act = async (r: KycSubmission, ok: boolean) => {
    let note = ''
    if (!ok) {
      const n = prompt(`Reason for rejecting ${r.full_name} (they will see this):`, 'Photos unclear, please resubmit')
      if (n === null) return
      note = n.trim() || 'Photos unclear, please resubmit'
    }
    setBusy(r.id)
    try {
      await api.reviewKyc(r.id, ok, note)
      toast(ok ? `${r.full_name} approved` : `${r.full_name} rejected`)
      setRows((x) => x?.filter((y) => y.id !== r.id) ?? x)
    } catch (e) { toast((e as Error).message, true) } finally { setBusy('') }
  }
  return (
    <main className="page"><div className="wrap">
      <div className="page-head"><div><p className="eyebrow">Admin</p><h1>KYC <em>queue</em></h1></div>{rows && <span className="chip">{rows.length} pending</span>}</div>
      {api.DEMO && <p className="notice">Demo mode auto-approves KYC. Connect Supabase to see real submissions.</p>}
      {error ? <ErrorState title="Couldn’t load the queue" message={error} onRetry={load} /> : !rows ? <div className="skeleton" style={{ height: 220 }} /> : rows.length === 0 && <Empty icon={<SealCheckIcon size={42} weight="fill" />} title="All caught up" />}
      <div style={{ display: 'grid', gap: 14 }}>
        <AnimatePresence>
          {rows?.map((r) => (
            <motion.div key={r.id} layout className="panel" exit={{ opacity: 0, x: 80 }}>
              <div className="bk-head">
                <div><h3>{r.full_name}</h3><p className="muted">{r.phone} · {r.id_type === 'nust' ? 'NUST ID' : 'CNIC'} ends {r.cnic_last4} · {new Date(r.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn sm" disabled={!!busy} onClick={() => act(r, true)}>{busy === r.id ? <Spinner size={16} /> : <CheckIcon size={16} weight="bold" />}Approve</button>
                  <button className="btn sm ghost danger" disabled={!!busy} onClick={() => act(r, false)}><XIcon size={16} weight="bold" />Reject</button>
                </div>
              </div>
              <div className="kyc-imgs">
                {r.urls.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt={['ID front', 'ID back', 'Selfie'][i]} /><span>{['ID front', 'ID back', 'Selfie'][i]}</span></a>)}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div></main>
  )
}
