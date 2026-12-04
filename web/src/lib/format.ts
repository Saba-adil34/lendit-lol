export const pkr = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-US')

export const daysBetween = (a: string, b: string) => {
  const d = (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000
  return Math.max(1, Math.round(d) + 1)
}

export const isoDate = (d: Date) => d.toISOString().slice(0, 10)

export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const prettyDate = (s: string) =>
  new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// Keep in sync with create_booking() in supabase/migrations.
export const quote = (pricePerDay: number, deposit: number, days: number) => {
  const rent = pricePerDay * days
  const fee = Math.round(rent * 0.1)
  return { rent, fee, deposit, total: rent + fee + deposit }
}

export const CNIC_RE = /^\d{5}-\d{7}-\d$/
export const NUST_RE = /^\d{5,8}$/
export const PHONE_RE = /^03\d{2}-?\d{7}$/
