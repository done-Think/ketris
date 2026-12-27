import type {
  ReceivedReviewFilter,
  ReceivedReviewSubject,
} from '@shared/contracts/reviews/review-moderation'
import type { components } from '@shared/types/generated/api'
import type { z } from 'zod'

import type { buildReviewDisputeSchema } from '../schemas/review-dispute-schema'
import type { buildReviewReplySchema } from '../schemas/review-reply-schema'

export type ReceivedReview = components['schemas']['ReceivedReview']

export type ReceivedReviewsPage = components['schemas']['ReceivedReviewsPage']

export type ReceivedReviewReply = NonNullable<ReceivedReview['reply']>

export type ReceivedReviewDispute = NonNullable<ReceivedReview['dispute']>

export type ReviewReplyRequest = components['schemas']['ReviewReplyRequest']

export type ReviewReplyResponse = components['schemas']['ReviewReplyResponse']

export type ReviewDisputeRequest = components['schemas']['ReviewDisputeRequest']

export type ReviewDisputeResponse = components['schemas']['ReviewDisputeResponse']

export type ReceivedReviewsSubject = ReceivedReviewSubject

export type ReceivedReviewsFilter = ReceivedReviewFilter

export type ReceivedReviewsUrlState = {
  filter: ReceivedReviewsFilter
  page: number
}

export type ReceivedReviewsQuery = ReceivedReviewsUrlState & {
  subject: ReceivedReviewsSubject
  pageSize: number
}

export type ReceivedReviewsEditorPathname =
  '/dashboard/public-profile' | '/dashboard/public-profile/agency'

export type ReceivedReviewStatus =
  | 'published'
  | 'privateComment'
  | 'commentHidden'
  | 'replied'
  | 'replyPending'
  | 'replyRemoved'
  | 'disputePending'
  | 'commentHiddenOnRequest'
  | 'disputeRejected'

export type ReceivedReviewAction = { kind: 'reply' | 'dispute'; reviewId: string }

export type ReplyToReviewVariables = {
  reviewId: string
  mode: 'create' | 'update'
  payload: ReviewReplyRequest
}

export type DisputeReviewVariables = {
  reviewId: string
  payload: ReviewDisputeRequest
}

export type ReviewReplyFormInput = z.input<ReturnType<typeof buildReviewReplySchema>>

export type ReviewReplyFormValues = z.output<ReturnType<typeof buildReviewReplySchema>>

export type ReviewDisputeFormInput = z.input<ReturnType<typeof buildReviewDisputeSchema>>

export type ReviewDisputeFormValues = z.output<ReturnType<typeof buildReviewDisputeSchema>>

export type ReceivedReviewsPanelProps = {
  subject: ReceivedReviewsSubject
  pathname: ReceivedReviewsEditorPathname
}

export type ReceivedReviewRowProps = {
  review: ReceivedReview
  showSubject: boolean
  replying: boolean
  onReply: () => void
  onCancelReply: () => void
  onReplied: () => void
  onDispute: () => void
}

export type ReviewReplyFormProps = {
  review: ReceivedReview
  onSaved: () => void
  onDone: () => void
}

export type ReviewDisputeDialogProps = {
  review: ReceivedReview
  onClose: () => void
}
