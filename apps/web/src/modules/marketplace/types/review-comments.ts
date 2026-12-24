import type { ReceivedReviewSubject } from '@shared/contracts/reviews/review-moderation'
import type { components } from '@shared/types/generated/api'
import type { z } from 'zod'

import type { buildReviewReportSchema } from '../schemas/review-report-schema'
import type { PublicReviewSubjectType } from './review-rating'

export type PublicReviewComment = components['schemas']['PublicReviewComment']

export type PublicReviewCommentsPage = components['schemas']['PublicReviewCommentsPage']

export type ReviewReportRequest = components['schemas']['ReviewReportRequest']

export type ReviewReportReason = ReviewReportRequest['reason']

export type PublicReviewCommentsSubject = ReceivedReviewSubject

export type PublicReviewCommentsQuery = {
  subject: PublicReviewCommentsSubject
  profileId: string
  page: number
  pageSize: number
}

export type ReviewReportFormInput = z.input<ReturnType<typeof buildReviewReportSchema>>

export type ReviewReportFormValues = z.output<ReturnType<typeof buildReviewReportSchema>>

export type ReportReviewCommentVariables = {
  reviewId: string
  payload: ReviewReportRequest
}

export type PublicReviewCommentsProps = {
  profileId: string
  subjectName: string
  subjectType: PublicReviewSubjectType
}

export type PublicReviewCommentCardProps = {
  comment: PublicReviewComment
  subjectName: string
  subjectType: PublicReviewSubjectType
  onReport: (reviewId: string) => void
}

export type ReviewReportDialogProps = {
  reviewId: string
  onClose: () => void
}
