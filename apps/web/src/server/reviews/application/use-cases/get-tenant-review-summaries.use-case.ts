import { assertCanReadTenantReviews } from '../../domain/review-access'
import { summarizeSubjectReviews } from '../../domain/review-summary'
import type { SubjectReviewSummary, TenantReviewRatingsInput } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class GetTenantReviewSummariesUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(input: TenantReviewRatingsInput): Promise<SubjectReviewSummary[]> {
    assertCanReadTenantReviews(input.actor)
    const subjectIds = [...new Set(input.subjectIds)]
    if (subjectIds.length === 0) return []

    const published = await this.repository.listPublishedReviews({
      tenantId: input.actor.tenantId,
      subjectType: input.subjectType,
      subjectIds,
    })
    const bySubject = new Map(published.map((entry) => [entry.subjectId, entry.reviews]))

    return subjectIds.map((subjectId) =>
      summarizeSubjectReviews(subjectId, bySubject.get(subjectId) ?? []),
    )
  }
}
