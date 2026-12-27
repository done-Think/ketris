import 'server-only'

import { reviewsContainer } from '@server/reviews/public/reviews-container'
import type { CriterionRating, ReviewRating } from '@server/reviews/public/reviews-container'
import { CONTRACT_REVIEW_OPTIONAL_CRITERIA } from '@shared/contracts/reviews/contract-review'

import type { PublicRatings } from '../application/ports/public-ratings.port'
import type { PublicCriterionRating, PublicRating } from '../types/directory'

function isPublicCriterion(criterion: string): criterion is PublicCriterionRating['criterion'] {
  return CONTRACT_REVIEW_OPTIONAL_CRITERIA.some((value) => value === criterion)
}

function publicCriteria(criteria: CriterionRating[]): PublicCriterionRating[] {
  return criteria.flatMap(({ criterion, average, count }) =>
    isPublicCriterion(criterion) ? [{ criterion, average, count }] : [],
  )
}

function toPublicRating(rating: ReviewRating | null): PublicRating | null {
  return rating && rating.average !== null ? { average: rating.average, count: rating.count } : null
}

export class ReviewsPublicRatings implements PublicRatings {
  async ratingsOf(...[subjectType, subjects]: Parameters<PublicRatings['ratingsOf']>) {
    const ratings = await reviewsContainer.getMarketplaceRatingsUseCase.execute({
      subjectType,
      subjects,
    })
    return new Map(ratings.map(({ subjectId, rating }) => [subjectId, toPublicRating(rating)]))
  }

  async summaryOf(...[subjectType, subject]: Parameters<PublicRatings['summaryOf']>) {
    const summary = await reviewsContainer.getPublicReviewSummaryUseCase.execute(
      subjectType,
      subject,
    )
    const rating = toPublicRating(summary?.rating ?? null)
    if (!summary || !rating) return null

    return {
      ...rating,
      distribution: summary.distribution,
      reviewerTypes: summary.reviewerTypes.map(({ type, rating: typeRating, count }) => ({
        type,
        average: typeRating?.average ?? null,
        count,
      })),
      criteria: publicCriteria(summary.criteria),
    }
  }
}
