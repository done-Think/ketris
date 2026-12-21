import type {
  AuthoredReviewQuery,
  NewReview,
  ReviewChanges,
  ReviewRecord,
} from '../../types/review-application'

export interface ReviewRepository {
  create(review: NewReview): Promise<ReviewRecord>
  findAuthored(query: AuthoredReviewQuery): Promise<ReviewRecord | null>
  update(changes: ReviewChanges): Promise<ReviewRecord | null>
}
