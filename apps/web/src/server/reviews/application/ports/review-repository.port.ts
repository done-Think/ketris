import type {
  AuthoredReviewQuery,
  NewReview,
  ReviewChanges,
  ReviewComment,
  ReviewCommentsQuery,
  ReviewRecord,
  SubjectScores,
  SubjectScoresQuery,
} from '../../types/review-application'

export interface ReviewRepository {
  create(review: NewReview): Promise<ReviewRecord>
  findAuthored(query: AuthoredReviewQuery): Promise<ReviewRecord | null>
  update(changes: ReviewChanges): Promise<ReviewRecord | null>
  listPublishedScores(query: SubjectScoresQuery): Promise<SubjectScores[]>
  listRecentComments(query: ReviewCommentsQuery): Promise<ReviewComment[]>
}
