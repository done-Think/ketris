import type {
  ModerationDecisionCommand,
  ModerationDecisionResult,
  ModerationGroupRecord,
  ModerationQueuePage,
  ModerationReviewDetailRecord,
  ReviewModerationQueueQuery,
} from '../../types/review-moderation'

export interface ReviewModerationRepository {
  listQueue(query: ReviewModerationQueueQuery): Promise<ModerationQueuePage>
  countPending(): Promise<number>
  findForModeration(reviewId: string): Promise<ModerationGroupRecord | null>
  findDetail(reviewId: string): Promise<ModerationGroupRecord<ModerationReviewDetailRecord> | null>
  applyDecision(command: ModerationDecisionCommand): Promise<ModerationDecisionResult>
}
