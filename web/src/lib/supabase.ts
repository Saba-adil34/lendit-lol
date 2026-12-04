import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null → app runs in DEMO mode (local data, nothing leaves the browser). */
export const supabase: SupabaseClient | null =
  url && key && !url.includes('YOUR-PROJECT') ? createClient(url, key) : null

export const DEMO = !supabase
export const AI_URL = ((import.meta.env.VITE_AI_URL as string | undefined) || '').replace(/\/$/, '')
