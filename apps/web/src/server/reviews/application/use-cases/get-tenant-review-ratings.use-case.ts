import { assertCanReadTenantReviews } from '../../domain/review-access'
import { rateReviews } from '../../domain/review-rating'
import type { SubjectRating, TenantReviewRatingsInput } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class GetTenantReviewRatingsUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(input: TenantReviewRatingsInput): Promise<SubjectRating[]> {
    assertCanReadTenantReviews(input.actor)
    const subjectIds = [...new Set(input.subjectIds)]
    if (subjectIds.length === 0) return []

    const scores = await this.repository.listPublishedScores({
      tenantId: input.actor.tenantId,
      subjectType: input.subjectType,
      subjectIds,
    })
    const bySubject = new Map(scores.map((entry) => [entry.subjectId, entry.reviewScores]))

    return subjectIds.map((subjectId) => ({
      subjectId,
      rating: rateReviews(bySubject.get(subjectId) ?? []),
    }))
  }
}
