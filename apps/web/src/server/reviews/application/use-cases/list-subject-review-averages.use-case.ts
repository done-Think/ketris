import { reviewAverages } from '../../domain/review-summary'
import type { ReviewAverage, SubjectReviewAveragesInput } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class ListSubjectReviewAveragesUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(input: SubjectReviewAveragesInput): Promise<ReviewAverage[]> {
    const [published] = await this.repository.listPublishedReviews({
      tenantId: input.tenantId,
      subjectType: input.subject.type,
      subjectIds: [input.subject.id],
    })
    return reviewAverages(published?.reviews ?? [])
  }
}
