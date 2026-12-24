import type { DirectoryRatingSubject } from '../../types/directory'
import type { RatedSubjectRef } from '../../types/public-ratings'
import type {
  PublicReviewCommentsPage,
  ReviewCommentReport,
  ReviewCommentSubject,
  ReviewCommentsPageQuery,
} from '../../types/review-comments'

export interface PublicReviewComments {
  commentsOf(
    subjectType: DirectoryRatingSubject,
    subject: RatedSubjectRef,
    page: ReviewCommentsPageQuery,
  ): Promise<PublicReviewCommentsPage>
  subjectOf(reviewId: string): Promise<ReviewCommentSubject | null>
  report(report: ReviewCommentReport): Promise<void>
}
