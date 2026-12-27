import type {
  PageView,
  PublicReviewCommentView,
  PublicReviewCommentsQuery,
} from '../../types/review-moderation'
import type { PublicReviewCommentRepository } from '../ports/public-review-comment-repository.port'
import { presentPublicComment } from '../present-received-review'

export class ListPublicReviewCommentsUseCase {
  constructor(private readonly repository: PublicReviewCommentRepository) {}

  async execute(query: PublicReviewCommentsQuery): Promise<PageView<PublicReviewCommentView>> {
    const { items, total } = await this.repository.listPublicComments(query)

    return {
      items: items.map(presentPublicComment),
      total,
      page: query.page,
      pageSize: query.pageSize,
    }
  }
}
