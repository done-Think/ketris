import { ReviewNotFoundError } from '../../domain/errors'
import { moderationPlan } from '../../domain/review-moderation'
import { singleReviewScore } from '../../domain/review-rating'
import type {
  DecideReviewModerationInput,
  ModerationDecisionView,
  ModerationGroupRecord,
  ModerationPlan,
} from '../../types/review-moderation'
import type { ReviewModerationNotifier } from '../ports/review-moderation-notifier.port'
import type { ReviewModerationRepository } from '../ports/review-moderation-repository.port'

export class DecideReviewModerationUseCase {
  constructor(
    private readonly repository: ReviewModerationRepository,
    private readonly notifier: ReviewModerationNotifier,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: DecideReviewModerationInput): Promise<ModerationDecisionView> {
    const group = await this.repository.findForModeration(input.reviewId)
    if (!group) throw new ReviewNotFoundError()

    const decidedAt = this.now()
    const plan = moderationPlan(group, input.reviewId, input.action, decidedAt)
    const { decision, closedDisputeReviewIds } = await this.repository.applyDecision({
      targetId: plan.targetId,
      tenantId: group.primary.tenantId,
      moderatorId: input.moderatorId,
      action: input.action,
      reason: input.reason,
      note: input.note?.trim() || null,
      changes: plan.changes,
      decidedAt,
    })
    await this.announce(group, plan, closedDisputeReviewIds)

    return { decision, moderationStatus: plan.resultStatus }
  }

  private async announce(
    group: ModerationGroupRecord,
    plan: ModerationPlan,
    closedDisputeReviewIds: readonly string[],
  ): Promise<void> {
    for (const change of plan.changes) {
      const member = group.members.find(({ id }) => id === change.reviewId)
      if (member && change.receivedNoticeAt)
        await this.notifier.reviewReceived({
          reviewId: member.id,
          score: singleReviewScore(member.scores),
        })
    }
    if (plan.authorOutcome)
      await this.notifier.reviewModerated({
        reviewId: group.primary.id,
        outcome: plan.authorOutcome,
      })
    for (const change of plan.changes)
      if (change.disputeOutcome && closedDisputeReviewIds.includes(change.reviewId))
        await this.notifier.disputeDecided({
          reviewId: change.reviewId,
          outcome: change.disputeOutcome,
        })
  }
}
