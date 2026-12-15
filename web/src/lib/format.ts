export const pkr = (n: number) => 'Rs ' + Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-US')

/** Parse a YYYY-MM-DD string as a LOCAL date (new Date('2026-12-16') would be UTC midnight). */
export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

/** Local calendar date as YYYY-MM-DD (toISOString() would give yesterday before 5am in Pakistan). */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Inclusive day count: same start and end = 1 day. Keep in sync with create_booking(). */
export const daysBetween = (a: string, b: string) => {
  const d = (parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000
  return Math.max(1, Math.round(d) + 1)
}

export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const prettyDate = (s: string) =>
  (s.length === 10 ? parseDate(s) : new Date(s)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// Keep in sync with create_booking() in supabase/migrations.
export const quote = (pricePerDay: number, deposit: number, days: number) => {
  const rent = pricePerDay * days
  const fee = Math.round(rent * 0.1)
  return { rent, fee, deposit, total: rent + fee + deposit }
}

export const CNIC_RE = /^\d{5}-\d{7}-\d$/
export const NUST_RE = /^\d{5,8}$/
export const PHONE_RE = /^03\d{2}-?\d{7}$/

export const MAX_IMAGE_BYTES = 8_000_000

/** Sample listings shown while the database is empty. They can't be booked on the live site. */
export const isSample = (id: string) => id.startsWith('demo-')
