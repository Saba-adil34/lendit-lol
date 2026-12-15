/**
 * One data layer for the whole app.
 * - With Supabase env vars → real database, auth, storage.
 * - Without → DEMO mode backed by localStorage, so the UI is fully clickable.
 */
import { supabase, DEMO, AI_URL } from './supabase'
import { CATEGORIES, DEMO_ITEMS } from './demo'
import { daysBetween, quote, CNIC_RE, NUST_RE } from './format'
import type { Booking, BookingStage, IdType, Item, KycSubmission, ListingDraft, Profile } from './types'

export { CATEGORIES, DEMO }

/* ---------------- demo store ---------------- */
const KEY = 'lendit-demo-v1'
interface DemoStore {
  user: { id: string; email: string } | null
  profile: Profile | null
  items: Item[]
  bookings: Booking[]
  waitlist: string[]
}
const blank = (): DemoStore => ({ user: null, profile: null, items: [], bookings: [], waitlist: [] })
const load = (): DemoStore => {
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return blank()
  }
}
const save = (s: DemoStore) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: keep in memory only */
  }
}
const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms))
const sb = () => {
  if (!supabase) throw new Error('Supabase not configured')
  return supabase
}
const must = <T>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

/* ---------------- auth ---------------- */
/** Google sign-in. Redirects to Google, then back to `next` on this site, signed in. */
export async function signInWithGoogle(next = '/verify') {
  if (DEMO) {
    await wait()
    const s = load()
    s.user = { id: 'demo-user', email: 'demo@lendit.pk' }
    s.profile ??= { id: 'demo-user', full_name: 'Demo User', phone: '', area: '', kyc_status: 'none', cnic_last4: null, is_admin: true }
    save(s)
    return
  }
  const { error } = await sb().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + next, queryParams: { prompt: 'select_account' } },
  })
  if (error) throw new Error(error.message)
}

export async function signOut() {
  if (DEMO) {
    const s = load()
    s.user = null
    save(s)
    return
  }
  await sb().auth.signOut()
}

export async function currentUser() {
  if (DEMO) return load().user
  const { data } = await sb().auth.getSession()
  const u = data.session?.user
  return u ? { id: u.id, email: u.email ?? '' } : null
}

export function onAuthChange(cb: () => void) {
  if (DEMO) return () => {}
  const { data } = sb().auth.onAuthStateChange(() => cb())
  return () => data.subscription.unsubscribe()
}

export async function getProfile(): Promise<Profile | null> {
  if (DEMO) return load().profile
  const u = await currentUser()
  if (!u) return null
  return must(await sb().from('profiles').select('*').eq('id', u.id).maybeSingle()) as Profile | null
}

/** Signed-in user updates their own name/phone (RLS + column grant: nothing else is writable). */
export async function updateProfile(p: { full_name: string; phone: string }) {
  if (DEMO) {
    const s = load()
    if (s.profile) s.profile = { ...s.profile, ...p }
    save(s)
    return
  }
  const u = await currentUser()
  if (!u) throw new Error('Sign in first')
  const { error } = await sb().from('profiles').update(p).eq('id', u.id)
  if (error) throw new Error(/phone_format/.test(error.message) ? 'Phone must look like 03xx-xxxxxxx' : error.message)
}

/* ---------------- items ---------------- */
type ItemRow = Item & { photo_paths?: string[] }
const photoUrl = (path: string) =>
  path.startsWith('http') || path.startsWith('data:') ? path : sb().storage.from('item-photos').getPublicUrl(path).data.publicUrl
const mapItem = (r: ItemRow): Item => ({ ...r, photos: (r.photo_paths ?? r.photos ?? []).map(photoUrl) })

export async function listItems(opts: { category?: number; q?: string } = {}): Promise<Item[]> {
  if (DEMO) {
    await wait(250)
    const all = [...load().items, ...DEMO_ITEMS]
    const q = opts.q?.trim().toLowerCase()
    return all.filter((i) => (!opts.category || i.category_id === opts.category) && (!q || i.title.toLowerCase().includes(q)))
  }
  const rows = must(
    await sb().rpc('search_items', { p_category: opts.category ?? null, p_q: opts.q?.trim() || null, p_limit: 120 }),
  ) as ItemRow[]
  return rows.map(mapItem)
}

export async function getItem(id: string): Promise<Item | null> {
  if (DEMO) return [...load().items, ...DEMO_ITEMS].find((i) => i.id === id) ?? null
  const rows = must(await sb().rpc('get_item', { p_id: id })) as ItemRow[]
  return rows[0] ? mapItem(rows[0]) : null
}

export async function createItem(
  data: Pick<Item, 'title' | 'description' | 'category_id' | 'price_per_day' | 'deposit' | 'area'>,
  files: File[],
) {
  if (DEMO) {
    const s = load()
    const photos = await Promise.all(files.slice(0, 1).map(fileToDataUrl))
    s.items.unshift({ ...data, id: 'mine-' + Date.now(), owner_id: 'demo-user', status: 'active', photos, owner_name: s.profile?.full_name.split(' ')[0] || 'You', owner_verified: true })
    save(s)
    return
  }
  const u = await currentUser()
  if (!u) throw new Error('Sign in first')
  const item = must(await sb().from('items').insert({ ...data, owner_id: u.id }).select('id').single()) as { id: string }
  const uploaded: string[] = []
  try {
    for (const [i, f] of files.entries()) {
      const path = `${u.id}/${item.id}/${i}-${Date.now()}.${ext(f)}`
      must(await sb().storage.from('item-photos').upload(path, f, { contentType: f.type }))
      uploaded.push(path)
      must(await sb().from('item_photos').insert({ item_id: item.id, path, sort: i }))
    }
  } catch (e) {
    // Don't leave a half-made listing with missing photos behind.
    await sb().from('items').delete().eq('id', item.id)
    if (uploaded.length) await sb().storage.from('item-photos').remove(uploaded)
    throw new Error('Photo upload failed, nothing was published. ' + (e as Error).message)
  }
}

/** Owner deletes their listing (RLS: owner only). Blocked if it has bookings, so history isn't lost. */
export async function deleteItem(item: Item) {
  if (DEMO) {
    const s = load()
    s.items = s.items.filter((i) => i.id !== item.id)
    save(s)
    return
  }
  const { data, error } = await sb().from('items').delete().eq('id', item.id).select('id')
  if (error) {
    if (error.code === '23503' || /foreign key/i.test(error.message)) throw new Error('This item has bookings, so it can’t be deleted.')
    throw new Error(error.message)
  }
  // RLS turns a forbidden delete into "0 rows" rather than an error.
  if (!data?.length) throw new Error('Couldn’t delete this listing. Refresh and try again.')
  // clean up the photo files (public URL → storage path)
  const paths = item.photos.map((u) => u.split('/item-photos/')[1]).filter(Boolean) as string[]
  if (paths.length) await sb().storage.from('item-photos').remove(paths)
}

/* ---------------- KYC ---------------- */
export async function submitKyc(p: { full_name: string; phone: string; area: string; id_type: IdType; id_number: string; front: File; back: File; selfie: Blob }) {
  if (p.id_type === 'cnic' && !CNIC_RE.test(p.id_number)) throw new Error('CNIC format must be #####-#######-#')
  if (p.id_type === 'nust' && !NUST_RE.test(p.id_number)) throw new Error('NUST registration / CMS number must be 5–8 digits')
  if (DEMO) {
    await wait(900)
    const s = load()
    s.profile = { ...(s.profile as Profile), full_name: p.full_name, phone: p.phone, area: p.area, cnic_last4: p.id_number.slice(-4), id_type: p.id_type, kyc_status: 'verified' }
    save(s)
    return
  }
  const u = await currentUser()
  if (!u) throw new Error('Sign in first')
  const up = async (name: string, f: Blob) => {
    const path = `${u.id}/${Date.now()}-${name}.jpg`
    must(await sb().storage.from('kyc').upload(path, f, { contentType: f.type || 'image/jpeg' }))
    return path
  }
  const [front_path, back_path, selfie_path] = await Promise.all([up('front', p.front), up('back', p.back), up('selfie', p.selfie)])
  must(
    await sb().rpc('submit_kyc', {
      p_full_name: p.full_name, p_phone: p.phone, p_area: p.area, p_id_type: p.id_type, p_id_number: p.id_number,
      p_front: front_path, p_back: back_path, p_selfie: selfie_path,
    }),
  )
}

export async function pendingKyc(): Promise<(KycSubmission & { urls: string[] })[]> {
  if (DEMO) return []
  const rows = must(await sb().from('kyc_submissions').select('*').eq('status', 'pending').order('created_at')) as KycSubmission[]
  return Promise.all(
    rows.map(async (r) => {
      const { data } = await sb().storage.from('kyc').createSignedUrls([r.front_path, r.back_path, r.selfie_path], 600)
      return { ...r, urls: (data ?? []).map((d) => d.signedUrl ?? '') }
    }),
  )
}

export async function reviewKyc(id: string, approve: boolean, note = '') {
  must(await sb().rpc('review_kyc', { p_id: id, p_approve: approve, p_note: note }))
}

/* ---------------- bookings ---------------- */
export async function createBooking(item: Item, start: string, end: string) {
  if (DEMO) {
    await wait(700)
    const s = load()
    const days = daysBetween(start, end)
    const q = quote(item.price_per_day, item.deposit, days)
    s.bookings.unshift({
      id: 'B' + (1000 + s.bookings.length), item_id: item.id, item_title: item.title, renter_id: 'demo-user', owner_id: item.owner_id ?? 'owner',
      start_date: start, end_date: end, days, ...q, stage: 'requested', created_at: new Date().toISOString(), role: 'renter',
    })
    save(s)
    return
  }
  must(await sb().rpc('create_booking', { p_item: item.id, p_start: start, p_end: end }))
}

export async function myBookings(): Promise<Booking[]> {
  if (DEMO) return load().bookings
  const u = await currentUser()
  if (!u) return []
  const rows = must(await sb().from('bookings').select('*').order('created_at', { ascending: false })) as Omit<Booking, 'role'>[]
  return rows.map((b) => ({ ...b, role: b.owner_id === u.id ? 'owner' : 'renter' }))
}

export async function moveBooking(b: Booking, to: BookingStage, photo?: Blob) {
  if (DEMO) {
    await wait(600)
    const s = load()
    const x = s.bookings.find((y) => y.id === b.id)
    if (x) x.stage = to
    save(s)
    return
  }
  const u = await currentUser()
  const paths: string[] = []
  if (photo && u) {
    const path = `${b.id}/${u.id}/${to}-${Date.now()}.jpg`
    must(await sb().storage.from('booking-photos').upload(path, photo, { contentType: 'image/jpeg' }))
    paths.push(path)
  }
  must(await sb().rpc('transition_booking', { p_booking: b.id, p_to: to, p_photos: paths, p_note: null }))
}

/** Other party's name + phone. Only returned once the booking is accepted (enforced in SQL). */
export async function bookingContact(b: Booking): Promise<{ full_name: string; phone: string } | null> {
  if (DEMO) return { full_name: b.role === 'renter' ? 'Demo lender' : 'Demo renter', phone: '0300-1234567' }
  const rows = must(await sb().rpc('booking_contact', { p_booking: b.id })) as { full_name: string; phone: string }[]
  return rows[0] ?? null
}

/* ---------------- waitlist ---------------- */
export async function joinWaitlist(email: string) {
  if (DEMO) {
    await wait()
    const s = load()
    if (!s.waitlist.includes(email)) s.waitlist.push(email)
    save(s)
    return
  }
  const { error } = await sb().from('waitlist').insert({ email: email.toLowerCase(), source: 'landing' })
  if (error && !error.message.includes('duplicate')) throw new Error(error.message)
}

/* ---------------- AI service (LangGraph) ---------------- */
export const AI_ENABLED = !!AI_URL

async function aiFetch(path: string, init: RequestInit) {
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : 'demo'
  let r: Response
  try {
    r = await fetch(AI_URL + path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } })
  } catch {
    throw new Error('The AI assistant is offline right now.')
  }
  if (!r.ok) {
    const body = await r.text()
    let msg = body
    try { const j = JSON.parse(body); msg = typeof j.detail === 'string' ? j.detail : j.message ?? body } catch { /* plain text */ }
    throw new Error(msg.slice(0, 160) || `AI service error (${r.status})`)
  }
  return r.json()
}

/** Step 1: photos → graph runs until the human-review interrupt, returns a draft. */
export async function aiDraftListing(files: File[], hint: string): Promise<{ thread_id: string; draft: ListingDraft }> {
  const fd = new FormData()
  files.slice(0, 3).forEach((f) => fd.append('photos', f))
  fd.append('hint', hint)
  return aiFetch('/listing/draft', { method: 'POST', body: fd })
}

/** Step 2: owner's edits resume the graph past the interrupt; returns the validated listing. */
export async function aiApproveListing(thread_id: string, edits: Partial<ListingDraft>): Promise<{ listing: ListingDraft; warnings: string[] }> {
  return aiFetch(`/listing/${thread_id}/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(edits) })
}

export async function aiConcierge(message: string, thread_id?: string): Promise<{ thread_id: string; reply: string; item_ids: string[] }> {
  return aiFetch('/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, thread_id }) })
}

/* ---------------- helpers ---------------- */
const ext = (f: File) => (f.name.split('.').pop() || 'jpg').toLowerCase()
const fileToDataUrl = (f: File) =>
  new Promise<string>((res) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.readAsDataURL(f)
  })
