import type { REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'

export type ReviewCriterion = (typeof REVIEW_CRITERIA)[number]

export interface ReviewScoreInput {
  criterion: ReviewCriterion
  score: number
}

export interface ReviewRating {
  average: number | null
  count: number
}
