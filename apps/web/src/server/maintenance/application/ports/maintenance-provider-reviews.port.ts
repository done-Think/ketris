import type { ReviewActor, SubjectReviewSummary } from '../../types/maintenance-review'

export interface MaintenanceProviderReviews {
  summaries(actor: ReviewActor, providerIds: readonly string[]): Promise<SubjectReviewSummary[]>
}
