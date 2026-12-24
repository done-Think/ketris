import type { REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'
import type { ReviewContentFlag } from '@shared/contracts/reviews/review-content-filter'
import type {
  ReviewModerationAction,
  ReviewModerationQueueStatus,
} from '@shared/contracts/reviews/review-moderation'
import type { components } from '@shared/types/generated/api'
import type { z } from 'zod'

import type { buildReviewModerationDecisionSchema } from '../schemas/review-moderation-decision-schema'

export type ReviewModerationQueuePage = components['schemas']['ReviewModerationQueuePage']

export type ReviewModerationQueueItem = components['schemas']['ReviewModerationQueueItem']

export type ReviewModerationQueueReason = ReviewModerationQueueItem['reasons'][number]

export type ReviewModerationSummary = components['schemas']['ReviewModerationSummary']

export type ReviewModerationDetail = components['schemas']['ReviewModerationDetail']

export type ReviewModerationDecision = NonNullable<
  components['schemas']['ReviewModerationDecision']
>

export type ReviewModerationDecisionRequest =
  components['schemas']['ReviewModerationDecisionRequest']

export type ReviewModerationDecisionResult = components['schemas']['ReviewModerationDecisionResult']

export type ReviewModerationSubject = components['schemas']['ReviewModerationSubject']

export type ReviewModerationGroupMember = components['schemas']['ReviewModerationGroupMember']

export type ReviewModerationChoice = {
  key: string
  reviewId: string
  subject: ReviewModerationSubject | null
  action: ReviewModerationAction
}

export type ReviewModerationSourceStatus = components['schemas']['ReviewModerationSourceStatus']

export type ReviewModerationTab = ReviewModerationQueueStatus

export type ReviewModerationUrlState = {
  tab: ReviewModerationTab
  page: number
}

export type ReviewModerationQueueQuery = {
  status: ReviewModerationTab
  page: number
  pageSize: number
}

export type DecideReviewModerationVariables = {
  reviewId: string
  payload: ReviewModerationDecisionRequest
}

export type ReviewModerationDecisionFormInput = z.input<
  ReturnType<typeof buildReviewModerationDecisionSchema>
>

export type ReviewModerationDecisionFormValues = z.output<
  ReturnType<typeof buildReviewModerationDecisionSchema>
>

export type ReviewModerationTableProps = {
  tab: ReviewModerationTab
  items: readonly ReviewModerationQueueItem[]
  onAnalyze: (reviewId: string) => void
}

export type ReviewModerationReasonChipsProps = {
  reasons: ReviewModerationQueueItem['reasons']
}

export type ReviewModerationDialogProps = {
  reviewId: string
  onDecided: () => void
  onClose: () => void
}

export type ReviewModerationDecisionFormProps = {
  detail: ReviewModerationDetail
  onDecided: () => void
  onClose: () => void
}

export type ReviewModerationDetailSummaryProps = {
  detail: ReviewModerationDetail
}

export type ReviewModerationMemberProps = {
  member: ReviewModerationGroupMember
}

export type ReviewModerationCriterion = (typeof REVIEW_CRITERIA)[number]

export type ReviewModerationContentFlags = readonly ReviewContentFlag[]
