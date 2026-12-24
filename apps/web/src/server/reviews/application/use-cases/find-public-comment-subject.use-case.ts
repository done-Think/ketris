import type { PublicCommentSubject } from '../../types/review-moderation'
import type { PublicReviewCommentRepository } from '../ports/public-review-comment-repository.port'

export class FindPublicCommentSubjectUseCase {
  constructor(private readonly repository: PublicReviewCommentRepository) {}

  async execute(reviewId: string): Promise<PublicCommentSubject | null> {
    const target = await this.repository.findReportTarget(reviewId)
    return target?.subject ?? null
  }
}
