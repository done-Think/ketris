import { publicContractCriteria, ratingsByReviewerType } from '../../domain/public-review-summary'
import { reviewHeadlineScores } from '../../domain/review-headline'
import {
  publicReviewRating,
  rateReviews,
  reviewScoreDistribution,
} from '../../domain/review-rating'
import type {
  PublicReviewSummary,
  PublicSubjectRef,
  PublicSubjectsQuery,
} from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class GetPublicReviewSummaryUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(
    subjectType: PublicSubjectsQuery['subjectType'],
    subject: PublicSubjectRef,
  ): Promise<PublicReviewSummary | null> {
    const reviews = await this.repository.listPublicSubjectReviews({ subjectType, subject })
    const reviewScores = reviews.map(({ scores }) => reviewHeadlineScores(scores))
    const rating = publicReviewRating(rateReviews(reviewScores))
    if (!rating) return null

    return {
      rating,
      distribution: reviewScoreDistribution(reviewScores),
      reviewerTypes: ratingsByReviewerType(subjectType, reviews),
      criteria: publicContractCriteria(reviews),
    }
  }
}
