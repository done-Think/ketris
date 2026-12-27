import type { ResponsiveStyleValue } from '@mui/system'
import type { ViewMode } from './search'
import type { PublicRating, PublicReviewSummary } from './review-rating'

export type AgencyProfileStatus = 'DRAFT' | 'PUBLISHED'

export type AgencyTeamHighlight = {
  userId: string
  name: string
  avatarUrl: string | null
}

export type AgencyProfile = {
  id: string
  name: string
  headline: string | null
  legalCreci: string | null
  logoInitials: string
  bannerUrl: string | null
  brand: {
    primaryColor: string | null
    secondaryColor: string | null
    backgroundColor: string | null
    logoUrl: string | null
  }
  headquarters: string | null
  address: string | null
  coverage: string[]
  segments: string[]
  activeListings: number
  brokersCount: number
  dealsClosed: number
  responseTime: string | null
  yearsInMarket: number | null
  rating: PublicRating
  reviewSummary: PublicReviewSummary
  phone: string | null
  email: string | null
  summary: string | null
  href: string
  teamHighlights: AgencyTeamHighlight[]
  featuredListings: Array<{
    title: string
    location: string
    price: string
    href: string
    image?: string
  }>
}

export type AgencyCardProps = AgencyProfile & {
  viewMode?: ViewMode
}

export type AgencyPublicProfilePageProps = {
  publicLinkEnabled?: boolean
  agency: AgencyProfile
  publicHandle?: string
}

export type AgencyProfileHeroProps = {
  agency: AgencyProfile
}

export type AgencyBrandBannerProps = {
  agency: AgencyProfile
  size: 'compact' | 'hero'
}

export type AgencyAdaptiveBrandHeaderVariant = 'compact' | 'list' | 'hero'

export type AgencyAdaptiveBrandHeaderProps = {
  agency: AgencyProfile
  variant: AgencyAdaptiveBrandHeaderVariant
  showBanner?: boolean
  showHeadquarters?: boolean
}

export type AgencyBrand = AgencyProfile['brand']

export type BrandHeaderConfig = {
  height: ResponsiveStyleValue<number>
  columns: ResponsiveStyleValue<string>
  padding: ResponsiveStyleValue<number>
  paddingLeft: ResponsiveStyleValue<string>
  titleFontSize: ResponsiveStyleValue<number>
  titleLineHeight: number
  creciFontSize: ResponsiveStyleValue<number>
  fallbackFontSize: number
  noWrapTitle: boolean
}
