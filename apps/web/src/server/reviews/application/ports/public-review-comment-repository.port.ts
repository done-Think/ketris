import type {
  NewReviewReport,
  PublicReviewCommentsPage,
  PublicReviewCommentsQuery,
  ReviewReportTarget,
} from '../../types/review-moderation'

export interface PublicReviewCommentRepository {
  listPublicComments(query: PublicReviewCommentsQuery): Promise<PublicReviewCommentsPage>
  findReportTarget(reviewId: string): Promise<ReviewReportTarget | null>
  hasReport(reviewId: string, reporterKey: string): Promise<boolean>
  createReport(report: NewReviewReport): Promise<void>
}
