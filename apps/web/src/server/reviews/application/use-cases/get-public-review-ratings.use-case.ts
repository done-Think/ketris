import { publicReviewRating, rateReviews } from '../../domain/review-rating'
import type { PublicReviewRatingsInput, PublicSubjectRating } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class GetPublicReviewRatingsUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(input: PublicReviewRatingsInput): Promise<PublicSubjectRating[]> {
    const subjectIds = [...new Set(input.subjectIds)]
    if (subjectIds.length === 0) return []

    const scores = await this.repository.listPublishedScores({ ...input, subjectIds })
    const bySubject = new Map(scores.map((entry) => [entry.subjectId, entry.reviewScores]))

    return subjectIds.map((subjectId) => ({
      subjectId,
      rating: publicReviewRating(rateReviews(bySubject.get(subjectId) ?? [])),
    }))
  }
}
