import type {
  NewReviewDispute,
  NewReviewReply,
  ReceivedReviewRecord,
  ReceivedReviewsPage,
  ReceivedReviewsQuery,
  ReviewDisputeRecord,
  ReviewReplyChange,
  ReviewReplyRecord,
} from '../../types/review-moderation'

export interface ReviewResponseRepository {
  listReceived(query: ReceivedReviewsQuery): Promise<ReceivedReviewsPage>
  findReceived(tenantId: string, reviewId: string): Promise<ReceivedReviewRecord | null>
  createReply(reply: NewReviewReply): Promise<ReviewReplyRecord>
  updateReply(change: ReviewReplyChange): Promise<ReviewReplyRecord | null>
  createDispute(dispute: NewReviewDispute): Promise<ReviewDisputeRecord>
}
