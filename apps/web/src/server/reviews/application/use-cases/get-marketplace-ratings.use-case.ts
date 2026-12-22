import { publicReviewRating, rateReviews } from '../../domain/review-rating'
import type { PublicSubjectRating, PublicSubjectsQuery } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class GetMarketplaceRatingsUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(query: PublicSubjectsQuery): Promise<PublicSubjectRating[]> {
    const scores = await this.repository.listPublicSubjectScores(query)
    const bySubject = new Map(scores.map((entry) => [entry.subjectId, entry.reviewScores]))

    return query.subjects.map(({ id }) => ({
      subjectId: id,
      rating: publicReviewRating(rateReviews(bySubject.get(id) ?? [])),
    }))
  }
}
