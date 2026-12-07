import type { PublicProfileStatus } from './public-profile-status'

export interface BrokerListingSummary {
  id: string
  title: string
  purpose: 'RENT' | 'SALE' | 'BOTH'
  price: number
  neighborhood: string | null
  city: string | null
  coverUrl: string | null
}

export interface BrokerProfileStats {
  activeListings: number
  dealsClosed: number
}

export interface BrokerProfile {
  id: string
  tenantId: string
  agencyName: string
  email: string
  displayName: string
  headline: string | null
  summary: string | null
  creci: string | null
  phone: string | null
  region: string | null
  coverage: string[]
  segments: string[]
  availability: string | null
  primaryColor: string | null
  secondaryColor: string | null
  backgroundColor: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  status: PublicProfileStatus
  publishedAt: Date | null
  stats: BrokerProfileStats
  recentListings: BrokerListingSummary[]
}

export type PublicBrokerProfile = Omit<BrokerProfile, 'tenantId'>

export interface BrokerProfileDraft {
  displayName: string
  headline: string | null
  summary: string | null
  creci: string | null
  phone: string | null
  region: string | null
  coverage: string[]
  segments: string[]
  availability: string | null
  primaryColor: string | null
  secondaryColor: string | null
  backgroundColor: string | null
  avatarUrl: string | null
  bannerUrl: string | null
}
