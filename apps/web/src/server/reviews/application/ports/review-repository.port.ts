import type {
  AuthoredReviewQuery,
  AuthoredSourceReview,
  AuthoredSourceReviewQuery,
  NewReview,
  ReviewChanges,
  ReviewComment,
  ReviewCommentsQuery,
  ReviewRecord,
  SubjectReviews,
  SubjectScores,
  SubjectScoresQuery,
} from '../../types/review-application'

export interface ReviewRepository {
  create(review: NewReview): Promise<ReviewRecord>
  findAuthored(query: AuthoredReviewQuery): Promise<ReviewRecord | null>
  findAuthoredBySource(query: AuthoredSourceReviewQuery): Promise<AuthoredSourceReview | null>
  update(changes: ReviewChanges): Promise<ReviewRecord | null>
  listPublishedScores(query: SubjectScoresQuery): Promise<SubjectScores[]>
  listPublishedReviews(query: SubjectScoresQuery): Promise<SubjectReviews[]>
  listRecentComments(query: ReviewCommentsQuery): Promise<ReviewComment[]>
}
