import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Tolerate common paste mistakes: quotes, spaces, trailing slash or /rest/v1/
const clean = (v?: string) => (v ?? '').trim().replace(/^["']|["']$/g, '').trim()
const url = clean(import.meta.env.VITE_SUPABASE_URL).replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '')
const key = clean(import.meta.env.VITE_SUPABASE_ANON_KEY)

let client: SupabaseClient | null = null
if (url && key && !url.includes('YOUR-PROJECT')) {
  try {
    client = createClient(url, key)
  } catch (e) {
    // Never blank the whole site over a bad env var: fall back to demo mode and say why.
    console.error('[LendIt] Supabase config invalid, running in demo mode:', e)
  }
}

/** null → app runs in DEMO mode (local data, nothing leaves the browser). */
export const supabase: SupabaseClient | null = client
export const DEMO = !supabase
export const AI_URL = ((import.meta.env.VITE_AI_URL as string | undefined) || '').replace(/\/$/, '')
