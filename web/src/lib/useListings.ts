import { useEffect, useState } from 'react'
import { listItems } from './api'
import { DEMO_ITEMS } from './demo'
import type { Item } from './types'

// One shared request for the landing page (hero cards, categories, stats).
let cache: Promise<Item[]> | null = null
const fetchOnce = () => (cache ??= listItems().catch(() => [] as Item[]))

/**
 * Real listings from the database. `real` is false when there are none yet,
 * in which case `items` falls back to the sample items so the page isn't empty.
 */
export function useListings() {
  const [state, setState] = useState<{ items: Item[]; real: boolean; ready: boolean }>({ items: [], real: false, ready: false })
  useEffect(() => {
    let live = true
    // don't hold the landing animation hostage to a slow network
    const t = setTimeout(() => live && setState((s) => (s.ready ? s : { items: DEMO_ITEMS, real: false, ready: true })), 2500)
    fetchOnce().then((rows) => {
      if (!live) return
      clearTimeout(t)
      setState(rows.length ? { items: rows, real: true, ready: true } : { items: DEMO_ITEMS, real: false, ready: true })
    })
    return () => { live = false; clearTimeout(t) }
  }, [])
  return state
}
