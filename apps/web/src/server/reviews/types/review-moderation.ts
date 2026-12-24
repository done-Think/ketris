import type { ReviewContentFlag } from '@shared/contracts/reviews/review-content-filter'
import type {
  ReceivedReviewFilter,
  ReceivedReviewSubject,
  ReviewCommentVisibility,
  ReviewDisputeOutcome,
  ReviewModerationAction,
  ReviewModerationQueueStatus,
  ReviewModerationReason,
  ReviewModerationStatus,
  PublicReviewSubjectType,
  ReviewNoticeOutcome,
  ReviewReplyStatus,
  ReviewReportReason,
} from '@shared/contracts/reviews/review-moderation'

import type { ReviewRecord, ReviewSubjectType } from './review-application'

export type {
  ReceivedReviewFilter,
  ReceivedReviewSubject,
  ReviewCommentVisibility,
  ReviewContentFlag,
  ReviewDisputeOutcome,
  ReviewModerationAction,
  ReviewModerationQueueStatus,
  ReviewModerationReason,
  ReviewModerationStatus,
  ReviewReplyStatus,
  ReviewReportReason,
}

export type ReviewModeratedOutcome = ReviewNoticeOutcome

export type PublicCommentSubjectType = PublicReviewSubjectType

export interface ReviewModerationFields {
  commentVisibility: ReviewCommentVisibility
  contentFlags: ReviewContentFlag[]
  moderationStatus: ReviewModerationStatus
  receivedNoticeAt: Date | null
}

export type ReviewFilterResult = Pick<ReviewModerationFields, 'contentFlags' | 'moderationStatus'>

export type ReviewModerationChange = ReviewFilterResult &
  Pick<ReviewModerationFields, 'receivedNoticeAt'>

export interface ReviewReceivedEvent {
  reviewId: string
  score: number | null
}

export interface ReviewDisputeDecidedEvent {
  reviewId: string
  outcome: ReviewDisputeOutcome
}

export interface ReviewModeratedEvent {
  reviewId: string
  outcome: ReviewModeratedOutcome
}

export type ReviewVisibilityFacts = Pick<ReviewRecord, 'status' | 'moderationStatus'>

export type ReviewCommentFacts = ReviewVisibilityFacts &
  Pick<ReviewRecord, 'commentVisibility' | 'comment'> & { subject: { type: ReviewSubjectType } }

export interface SubjectCommentView {
  comment: string | null
  commentHidden: boolean
}
