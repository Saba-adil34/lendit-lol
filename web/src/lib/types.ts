export type CategorySlug = 'tools' | 'outdoor' | 'electronics' | 'events'

export interface Category {
  id: number
  slug: CategorySlug
  name: string
}

export interface Item {
  id: string
  owner_id: string | null
  category_id: number
  title: string
  description: string
  price_per_day: number
  deposit: number
  area: string
  status: 'active' | 'paused'
  photos: string[]
  owner_name: string
  owner_verified: boolean
}

export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected'
export type IdType = 'cnic' | 'nust'

export interface Profile {
  id: string
  full_name: string
  phone: string
  area: string
  kyc_status: KycStatus
  cnic_last4: string | null
  id_type?: IdType | null
  is_admin: boolean
}

export type BookingStage =
  | 'requested'
  | 'accepted'
  | 'handed_over'
  | 'returned'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'disputed'

export interface Booking {
  id: string
  item_id: string
  item_title: string
  renter_id: string
  owner_id: string
  start_date: string
  end_date: string
  days: number
  rent: number
  deposit: number
  fee: number
  total: number
  stage: BookingStage
  created_at: string
  role: 'renter' | 'owner'
}

export interface KycSubmission {
  id: string
  user_id: string
  full_name: string
  phone: string
  cnic_last4: string
  id_type?: IdType
  front_path: string
  back_path: string
  selfie_path?: string | null  // only on submissions made before the selfie step was removed
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export interface ListingDraft {
  title: string
  category: CategorySlug
  description: string
  condition: string
  price_per_day: number
  deposit: number
  reasoning: string
}
