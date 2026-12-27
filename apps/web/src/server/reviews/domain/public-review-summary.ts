import {
  CONTRACT_REVIEW_OPTIONAL_CRITERIA,
  REVIEWER_TYPES,
} from '@shared/contracts/reviews/contract-review'

import type { ReviewerType } from '../types/contract-review'
import type {
  CriterionRating,
  PublicSubjectReview,
  PublicSubjectsQuery,
  ReviewerTypeRating,
} from '../types/review-application'
import { reviewHeadlineScores } from './review-headline'
import { publicReviewRating, rateReviews } from './review-rating'

export function reviewerTypeOf(
  review: Pick<PublicSubjectReview, 'reviewerType' | 'sourceType'>,
): ReviewerType | null {
  if (review.reviewerType) return review.reviewerType
  return review.sourceType === 'VISIT' ? 'VISITOR' : null
}

export function ratingsByReviewerType(
  subjectType: PublicSubjectsQuery['subjectType'],
  reviews: readonly PublicSubjectReview[],
): ReviewerTypeRating[] {
  if (subjectType !== 'AGENCY') return []

  return REVIEWER_TYPES.map((type) => {
    const ofType = reviews.filter((review) => reviewerTypeOf(review) === type)
    const rating = rateReviews(ofType.map(({ scores }) => reviewHeadlineScores(scores)))
    return { type, rating: publicReviewRating(rating), count: rating.count }
  })
}

export function publicContractCriteria(reviews: readonly PublicSubjectReview[]): CriterionRating[] {
  return CONTRACT_REVIEW_OPTIONAL_CRITERIA.flatMap((criterion) => {
    const scores = reviews.flatMap(({ sourceType, scores: entries }) =>
      sourceType === 'CONTRACT'
        ? entries.filter((entry) => entry.criterion === criterion).map(({ score }) => [score])
        : [],
    )
    const rating = rateReviews(scores)
    if (rating.count === 0) return []
    return [
      { criterion, average: publicReviewRating(rating)?.average ?? null, count: rating.count },
    ]
  })
}
