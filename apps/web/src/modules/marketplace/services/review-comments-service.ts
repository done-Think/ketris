import { BaseService } from '@shared/lib/api/base-service'

import type {
  PublicReviewCommentsPage,
  PublicReviewCommentsQuery,
  ReviewReportRequest,
} from '../types/review-comments'

const profilePaths = {
  agency: '/marketplace/agencies',
  broker: '/marketplace/brokers',
} as const

export class ReviewCommentsService extends BaseService {
  list({
    subject,
    profileId,
    page,
    pageSize,
  }: PublicReviewCommentsQuery): Promise<PublicReviewCommentsPage> {
    return this.http.get<PublicReviewCommentsPage>(
      `${profilePaths[subject]}/${encodeURIComponent(profileId)}/reviews`,
      { params: { page, pageSize } },
    )
  }

  report(reviewId: string, payload: ReviewReportRequest): Promise<void> {
    return this.http
      .post<unknown>(`/marketplace/reviews/${encodeURIComponent(reviewId)}/reports`, payload)
      .then(() => undefined)
  }
}

export const reviewCommentsService = new ReviewCommentsService()
