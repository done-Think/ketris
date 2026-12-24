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
    const [entry] = await this.repository.listPublicSubjectScores({
      subjectType,
      subjects: [subject],
    })
    const reviewScores = entry?.reviewScores ?? []
    const rating = publicReviewRating(rateReviews(reviewScores))
    if (!rating) return null

    return { rating, distribution: reviewScoreDistribution(reviewScores) }
  }
}
