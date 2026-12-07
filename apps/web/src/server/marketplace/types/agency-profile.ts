import type { PublicProfileStatus } from './public-profile-status'

export interface AgencyListingSummary {
  id: string
  title: string
  purpose: 'RENT' | 'SALE' | 'BOTH'
  price: number
  neighborhood: string | null
  city: string | null
  coverUrl: string | null
}

export interface AgencyTeamHighlight {
  userId: string
  name: string
  avatarUrl: string | null
  order: number
}

export interface AgencyProfileStats {
  activeListings: number
  brokersCount: number
  dealsClosed: number
}

export interface AgencyProfile {
  id: string
  displayName: string
  headline: string | null
  summary: string | null
  legalCreci: string | null
  headquarters: string | null
  address: string | null
  phone: string | null
  email: string | null
  coverage: string[]
  segments: string[]
  yearsInMarket: number | null
  primaryColor: string | null
  secondaryColor: string | null
  backgroundColor: string | null
  logoUrl: string | null
  bannerUrl: string | null
  status: PublicProfileStatus
  publishedAt: Date | null
  stats: AgencyProfileStats
  team: AgencyTeamHighlight[]
  featuredListings: AgencyListingSummary[]
}

export interface AgencyProfileTeamMemberInput {
  userId: string
  order: number
}

export interface AgencyProfileDraft {
  primaryColor?: string | null
  secondaryColor?: string | null
  displayName: string
  headline: string | null
  summary: string | null
  legalCreci: string | null
  headquarters: string | null
  address: string | null
  phone: string | null
  email: string | null
  coverage: string[]
  segments: string[]
  yearsInMarket: number | null
  backgroundColor: string | null
  logoUrl: string | null
  bannerUrl: string | null
  team: AgencyProfileTeamMemberInput[]
}
