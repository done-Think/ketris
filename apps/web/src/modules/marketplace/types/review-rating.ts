import type { components } from '@shared/types/generated/api'

import type { DirectorySort } from '@shared/contracts/marketplace/directory'

export type PublicRating = components['schemas']['PublicRating']

export type PublicReviewSummary = components['schemas']['PublicReviewSummary']

export type RatedProfileFields = {
  rating?: PublicRating
  reviewSummary?: PublicReviewSummary
}

export type DirectoryRatingFilters = {
  sort: DirectorySort
  minRating: number | null
}

export type PublicProfileReviewsProps = {
  accentColor: string
  summary: PublicReviewSummary
  subjectName: string
}

export type RatingDistributionRow = {
  stars: number
  count: number
  share: number
}

export type DirectoryRatingControlsProps = DirectoryRatingFilters & {
  onSortChange: (sort: DirectorySort) => void
  onMinRatingChange: (minRating: number | null) => void
}
