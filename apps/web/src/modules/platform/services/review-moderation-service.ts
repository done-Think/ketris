import { BaseService } from '@shared/lib/api/base-service'

import type {
  ReviewModerationDecisionRequest,
  ReviewModerationDecisionResult,
  ReviewModerationDetail,
  ReviewModerationQueuePage,
  ReviewModerationQueueQuery,
  ReviewModerationSummary,
} from '../types/review-moderation'

export class ReviewModerationService extends BaseService {
  private readonly path = '/platform/review-moderation'

  list(query: ReviewModerationQueueQuery): Promise<ReviewModerationQueuePage> {
    return this.http.get<ReviewModerationQueuePage>(this.path, { params: query })
  }

  summary(): Promise<ReviewModerationSummary> {
    return this.http.get<ReviewModerationSummary>(`${this.path}/summary`)
  }

  detail(reviewId: string): Promise<ReviewModerationDetail> {
    return this.http.get<ReviewModerationDetail>(`${this.path}/${encodeURIComponent(reviewId)}`)
  }

  decide(
    reviewId: string,
    payload: ReviewModerationDecisionRequest,
  ): Promise<ReviewModerationDecisionResult> {
    return this.http.post<ReviewModerationDecisionResult>(
      `${this.path}/${encodeURIComponent(reviewId)}/decisions`,
      payload,
    )
  }
}

export const reviewModerationService = new ReviewModerationService()
