import type { ReviewModerationSummary } from '../../types/review-moderation'
import type { ReviewModerationRepository } from '../ports/review-moderation-repository.port'

export class GetReviewModerationSummaryUseCase {
  constructor(private readonly repository: ReviewModerationRepository) {}

  async execute(): Promise<ReviewModerationSummary> {
    return { pending: await this.repository.countPending() }
  }
}
