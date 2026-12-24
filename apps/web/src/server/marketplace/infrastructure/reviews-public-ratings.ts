import 'server-only'

import { reviewsContainer } from '@server/reviews/public/reviews-container'
import type { ReviewRating } from '@server/reviews/public/reviews-container'

import type { PublicRatings } from '../application/ports/public-ratings.port'
import type { PublicRating } from '../types/directory'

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
    return summary && rating ? { ...rating, distribution: summary.distribution } : null
  }
}
