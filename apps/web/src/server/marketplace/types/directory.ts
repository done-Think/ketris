import type { DirectorySort } from '@shared/contracts/marketplace/directory'

export interface DirectoryQuery {
  q?: string
  page: number
  pageSize: number
  sort?: DirectorySort
  minRating?: number
}

export interface DirectoryPage<TItem> {
  items: TItem[]
  totalCount: number
  page: number
  pageSize: number
}

export interface DirectoryEntryKey {
  id: string
  tenantId: string
  publishedAt: Date | null
}

export interface PublicRating {
  average: number
  count: number
}

export interface PublicReviewerTypeRating {
  type: 'RENTER' | 'LANDLORD' | 'VISITOR'
  average: number | null
  count: number
}

export interface PublicCriterionRating {
  criterion: 'SERVICE' | 'MAINTENANCE_SPEED' | 'BILLING_CLARITY'
  average: number | null
  count: number
}

export interface PublicReviewSummary extends PublicRating {
  distribution: number[]
  reviewerTypes: PublicReviewerTypeRating[]
  criteria: PublicCriterionRating[]
}

export type DirectoryRatingSubject = 'AGENCY' | 'BROKER'

export type Rated<TItem> = TItem & { rating: PublicRating | null }
