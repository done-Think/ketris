import type {
  ReviewActor,
  ReviewParticipation,
  ReviewSourceType,
} from '../../types/review-application'

export interface ReviewSourceGateway {
  readonly type: ReviewSourceType
  findParticipation(sourceId: string, actor: ReviewActor): Promise<ReviewParticipation | null>
}
