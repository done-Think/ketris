import type {
  ModerationQueueItemView,
  PageView,
  ReviewModerationQueueQuery,
} from '../../types/review-moderation'
import type { ReviewModerationRepository } from '../ports/review-moderation-repository.port'
import { presentModerationQueueItem } from '../present-review-moderation'

export class ListReviewModerationQueueUseCase {
  constructor(private readonly repository: ReviewModerationRepository) {}

  async execute(query: ReviewModerationQueueQuery): Promise<PageView<ModerationQueueItemView>> {
    const { items, total } = await this.repository.listQueue(query)

    return {
      items: items.map(presentModerationQueueItem),
      total,
      page: query.page,
      pageSize: query.pageSize,
    }
  }
}
