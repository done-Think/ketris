import { assertCanReadTenantReviews, reviewCommentsLimit } from '../../domain/review-access'
import { rateReviews } from '../../domain/review-rating'
import type { ListReviewCommentsInput, ReviewCommentView } from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'

export class ListReviewCommentsUseCase {
  constructor(private readonly repository: ReviewRepository) {}

  async execute(input: ListReviewCommentsInput): Promise<ReviewCommentView[]> {
    assertCanReadTenantReviews(input.actor)
    const comments = await this.repository.listRecentComments({
      tenantId: input.actor.tenantId,
      subject: input.subject,
      limit: reviewCommentsLimit(input.limit),
    })

    return comments.map(({ scores, ...comment }) => ({
      ...comment,
      score: rateReviews([scores]).average,
    }))
  }
}
