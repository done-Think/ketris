import { BaseService } from '@shared/lib/api/base-service'

import type {
  ReceivedReviewDispute,
  ReceivedReviewReply,
  ReceivedReviewsPage,
  ReceivedReviewsQuery,
  ReviewDisputeRequest,
  ReviewDisputeResponse,
  ReviewReplyRequest,
  ReviewReplyResponse,
} from '../types/received-reviews'

export class ReceivedReviewsService extends BaseService {
  private reviewPath(reviewId: string) {
    return `/reviews/${encodeURIComponent(reviewId)}`
  }

  list(query: ReceivedReviewsQuery): Promise<ReceivedReviewsPage> {
    return this.http.get<ReceivedReviewsPage>('/reviews/received', { params: query })
  }

  reply(reviewId: string, payload: ReviewReplyRequest): Promise<ReceivedReviewReply | null> {
    return this.http
      .post<ReviewReplyResponse>(`${this.reviewPath(reviewId)}/reply`, payload)
      .then((data) => data.reply)
  }

  updateReply(reviewId: string, payload: ReviewReplyRequest): Promise<ReceivedReviewReply | null> {
    return this.http
      .patch<ReviewReplyResponse>(`${this.reviewPath(reviewId)}/reply`, payload)
      .then((data) => data.reply)
  }

  dispute(reviewId: string, payload: ReviewDisputeRequest): Promise<ReceivedReviewDispute | null> {
    return this.http
      .post<ReviewDisputeResponse>(`${this.reviewPath(reviewId)}/dispute`, payload)
      .then((data) => data.dispute)
  }
}

export const receivedReviewsService = new ReceivedReviewsService()
