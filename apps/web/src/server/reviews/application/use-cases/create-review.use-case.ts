import {
  ReviewNotEligibleError,
  ReviewRateLimitedError,
  ReviewSourceNotFoundError,
} from '../../domain/errors'
import {
  assertReviewWindowOpen,
  normalizeReviewComment,
  normalizeReviewScores,
} from '../../domain/review-policy'
import type {
  CreateReviewInput,
  ReviewSourceType,
  ReviewView,
} from '../../types/review-application'
import type { ReviewAttemptLimiter } from '../ports/review-attempt-limiter.port'
import type { ReviewRepository } from '../ports/review-repository.port'
import type { ReviewSourceGateway } from '../ports/review-source-gateway.port'
import { presentReview } from '../present-review'

export class CreateReviewUseCase {
  private readonly sources: ReadonlyMap<ReviewSourceType, ReviewSourceGateway>

  constructor(
    private readonly repository: ReviewRepository,
    sources: readonly ReviewSourceGateway[],
    private readonly limiter: ReviewAttemptLimiter,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.sources = new Map(sources.map((source) => [source.type, source]))
  }

  async execute(input: CreateReviewInput): Promise<ReviewView> {
    if (!(await this.limiter.consume(input.actor.userId))) throw new ReviewRateLimitedError()

    const gateway = this.sources.get(input.source.type)
    const participation = await gateway?.findParticipation(input.source.id, input.actor)
    if (!participation) throw new ReviewSourceNotFoundError()
    const { subject, completedAt } = participation
    if (!subject || !completedAt || participation.criteria.length === 0)
      throw new ReviewNotEligibleError()

    assertReviewWindowOpen(completedAt, this.now())
    const scores = normalizeReviewScores(
      input.scores,
      participation.criteria,
      participation.optionalCriteria,
    )
    const comment = normalizeReviewComment(input.comment)

    const review = await this.repository.create({
      tenantId: participation.tenantId,
      authorUserId: input.actor.userId,
      authorRole: input.actor.role,
      subject,
      source: input.source,
      reviewerType: participation.reviewerType ?? null,
      contractPeriod: participation.period?.key ?? null,
      scores,
      comment,
    })

    return presentReview(review)
  }
}
