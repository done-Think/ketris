import { ReviewNotFoundError } from '../../domain/errors'
import type { ModerationReviewDetailView } from '../../types/review-moderation'
import type { ReviewModerationRepository } from '../ports/review-moderation-repository.port'
import { presentModerationDetail } from '../present-review-moderation'

export class GetReviewModerationDetailUseCase {
  constructor(private readonly repository: ReviewModerationRepository) {}

  async execute(reviewId: string): Promise<ModerationReviewDetailView> {
    const group = await this.repository.findDetail(reviewId)
    if (!group) throw new ReviewNotFoundError()

    return presentModerationDetail(group)
  }
}
