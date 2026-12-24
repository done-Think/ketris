import type {
  PageView,
  PublicCommentSubject,
  PublicReviewCommentView,
  ReviewReportReason,
} from '@server/reviews/public/reviews-container'

export type { PublicReviewCommentView }

export type ReviewCommentSubject = PublicCommentSubject

export type PublicReviewCommentsPage = PageView<PublicReviewCommentView>

export interface ReviewCommentsPageQuery {
  page: number
  pageSize: number
}

export interface ProfileReviewCommentsInput extends ReviewCommentsPageQuery {
  id: string
}

export interface ReviewCommentReport {
  reviewId: string
  clientAddress: string
  reason: ReviewReportReason
  details: string | null
}
