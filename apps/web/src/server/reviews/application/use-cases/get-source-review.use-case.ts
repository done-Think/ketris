import { ReviewSourceNotFoundError } from '../../domain/errors'
import { reviewAuthorScope } from '../../domain/review-authorship'
import { isReviewWindowOpen, reviewDeadline } from '../../domain/review-policy'
import type {
  ReviewSourceType,
  SourceReviewInput,
  SourceReviewView,
} from '../../types/review-application'
import type { ReviewRepository } from '../ports/review-repository.port'
import type { ReviewSourceGateway } from '../ports/review-source-gateway.port'
import { presentReview } from '../present-review'

const notReviewable: SourceReviewView = {
  criteria: [],
  reviewableUntil: null,
  canReview: false,
  review: null,
}

export class GetSourceReviewUseCase {
  private readonly sources: ReadonlyMap<ReviewSourceType, ReviewSourceGateway>

  constructor(
    private readonly repository: ReviewRepository,
    sources: readonly ReviewSourceGateway[],
    private readonly now: () => Date = () => new Date(),
  ) {
    this.sources = new Map(sources.map((source) => [source.type, source]))
  }

  async execute(input: SourceReviewInput): Promise<SourceReviewView> {
    const gateway = this.sources.get(input.source.type)
    const participation = await gateway?.findParticipation(input.source.id, input.actor)
    if (!participation) throw new ReviewSourceNotFoundError()

    const { subject, criteria, completedAt } = participation
    if (!subject || criteria.length === 0) return notReviewable

    const authored = await this.repository.findAuthoredBySource({
      source: input.source,
      subjectType: subject.type,
      contractPeriod: participation.period?.key ?? null,
      ...reviewAuthorScope(input.actor),
    })

    const now = this.now()
    return {
      criteria,
      reviewableUntil: completedAt ? reviewDeadline(completedAt) : null,
      canReview: !authored && isReviewWindowOpen(completedAt, now),
      review: authored && !authored.removed ? presentReview(authored.record, now) : null,
    }
  }
}
