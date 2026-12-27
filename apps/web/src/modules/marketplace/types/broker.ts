import type { ViewMode } from './search'
import type { PublicRating, PublicReviewSummary } from './review-rating'

export type BrokerProfileStatus = 'DRAFT' | 'PUBLISHED'

export type BrokerProfile = {
  id: string
  agencyName: string
  email: string
  name: string
  headline: string | null
  creci: string | null
  avatar: string | null
  bannerUrl: string | null
  primaryColor: string | null
  backgroundColor: string | null
  region: string | null
  segments: string[]
  coverage: string[]
  activeListings: number
  dealsClosed: number
  responseTime: string | null
  rating: PublicRating
  reviewSummary: PublicReviewSummary
  phone: string | null
  availability: string | null
  summary: string | null
  href: string
  highlightedListings: Array<{
    title: string
    location: string
    price: string
    href: string
    image?: string
  }>
}

export type BrokerCardProps = BrokerProfile & {
  href: string
  viewMode?: ViewMode
}

export type BrokerPublicProfilePageProps = {
  publicLinkEnabled?: boolean
  broker: BrokerProfile
  publicHandle?: string
}

export type BrokerProfileHeroProps = {
  broker: BrokerProfile
}
