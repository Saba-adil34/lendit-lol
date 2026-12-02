import type { Category, Item } from './types'

export const CATEGORIES: Category[] = [
  { id: 1, slug: 'tools', name: 'Tools' },
  { id: 2, slug: 'outdoor', name: 'Outdoor & Camping' },
  { id: 3, slug: 'electronics', name: 'Electronics & Cameras' },
  { id: 4, slug: 'events', name: 'Home & Events' },
]

const NAMES: Record<number, string[]> = {
  1: ['Cordless drill', 'Extension ladder', 'Tile cutter', 'Pressure washer', 'Angle grinder', 'Power generator', 'Circular saw', 'Wet vacuum', 'Paint sprayer', 'Jigsaw'],
  2: ['Four-person tent', 'Sleeping bag', 'Camp stove', 'Cooler box', 'Hiking pack', 'Gazebo', 'Hammock', 'Lantern set', 'Kayak paddle', 'Fire pit'],
  3: ['DSLR kit', 'Projector', 'Bluetooth speaker', 'Drone', 'Tripod', 'Ring light', 'Action cam', 'Mixer deck', 'Gimbal', 'Mic set'],
  4: ['Folding table set', 'Chair pack', 'Steam cleaner', 'Party tent', 'Popcorn machine', 'String lights', 'Karaoke set', 'Carpet cleaner', 'Fog machine', 'Buffet warmers'],
}
const OWNERS = ['Ayesha', 'Bilal', 'Hamza', 'Sana', 'Usman', 'Mariam']
const AREAS = ['F-7', 'G-11', 'DHA', 'Bahria']

// Same pricing formula as the original prototype, so numbers match her design.
export const DEMO_ITEMS: Item[] = CATEGORIES.flatMap((c) =>
  NAMES[c.id].map((title, i) => {
    const b = c.id - 1
    return {
      id: `demo-${b * 10 + i}`,
      owner_id: null,
      category_id: c.id,
      title,
      description: `Well-kept ${title.toLowerCase()} available for pickup in ${AREAS[(i + b) % 4]}. Clean, tested and ready to go.`,
      price_per_day: 300 + ((i * 7 + b * 3) % 9) * 120,
      deposit: 1500 + ((i * 5 + b) % 6) * 800,
      area: AREAS[(i + b) % 4],
      status: 'active' as const,
      photos: [],
      owner_name: OWNERS[(i + b) % 6],
      owner_verified: true,
    }
  }),
)
