import type {
  ReviewActor,
  ReviewAverage,
  ReviewCommentView,
  SubjectReviewSummary,
} from '../../types/maintenance-review'

export interface MaintenanceProviderReviews {
  summaries(actor: ReviewActor, providerIds: readonly string[]): Promise<SubjectReviewSummary[]>
  comments(actor: ReviewActor, providerId: string): Promise<ReviewCommentView[]>
  averages(tenantId: string, providerId: string): Promise<ReviewAverage[]>
}
