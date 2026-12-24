import { receivedReviewsScope } from '../../domain/review-response-policy'
import type {
  ListReceivedReviewsInput,
  PageView,
  ReceivedReviewView,
} from '../../types/review-moderation'
import type { ReviewResponseRepository } from '../ports/review-response-repository.port'
import { presentReceivedReview } from '../present-received-review'

export class ListReceivedReviewsUseCase {
  constructor(
    private readonly repository: ReviewResponseRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ListReceivedReviewsInput): Promise<PageView<ReceivedReviewView>> {
    const scope = receivedReviewsScope(input.actor, input.subject)
    const { items, total } = await this.repository.listReceived({
      ...scope,
      filter: input.filter,
      page: input.page,
      pageSize: input.pageSize,
    })
    const now = this.now()

    return {
      items: items.map((review) => presentReceivedReview(input.actor, review, now)),
      total,
      page: input.page,
      pageSize: input.pageSize,
    }
  }
}
