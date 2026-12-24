import { RECEIVED_REVIEWS_FILTER_PARAM } from '@shared/contracts/reviews/review-moderation'
import type { ReviewChipTone } from '@shared/types/review-list'

import type {
  ReceivedReview,
  ReceivedReviewStatus,
  ReceivedReviewsUrlState,
} from '../types/received-reviews'

const filterParam = RECEIVED_REVIEWS_FILTER_PARAM
const pageParam = 'reviewsPage'

export const receivedReviewStatusTones: Record<ReceivedReviewStatus, ReviewChipTone> = {
  published: 'success',
  privateComment: 'neutral',
  commentHidden: 'neutral',
  replied: 'neutral',
  replyPending: 'warning',
  replyRemoved: 'error',
  disputePending: 'warning',
  commentHiddenOnRequest: 'success',
  disputeRejected: 'neutral',
}

export function receivedReviewsUrlQuery(
  current: URLSearchParams,
  next: ReceivedReviewsUrlState,
): Record<string, string> {
  const query = Object.fromEntries(
    [...current.entries()].filter(([key]) => key !== filterParam && key !== pageParam),
  )

  return {
    ...query,
    ...(next.filter === 'all' ? {} : { [filterParam]: next.filter }),
    ...(next.page > 1 ? { [pageParam]: String(next.page) } : {}),
  }
}

function disputeStatus(dispute: NonNullable<ReceivedReview['dispute']>): ReceivedReviewStatus {
  if (!dispute.decidedAt) return 'disputePending'
  return dispute.outcome === 'ACCEPTED' ? 'commentHiddenOnRequest' : 'disputeRejected'
}

function replyStatus(reply: NonNullable<ReceivedReview['reply']>): ReceivedReviewStatus {
  if (reply.moderationStatus === 'PENDING') return 'replyPending'
  return reply.moderationStatus === 'REMOVED' ? 'replyRemoved' : 'replied'
}

export function receivedReviewStatuses(review: ReceivedReview): ReceivedReviewStatus[] {
  const statuses: ReceivedReviewStatus[] = []
  const dispute = review.dispute ? disputeStatus(review.dispute) : null
  if (review.commentHidden) {
    if (dispute !== 'commentHiddenOnRequest') statuses.push('commentHidden')
  } else if (review.comment && !review.commentPublic) statuses.push('privateComment')
  if (dispute) statuses.push(dispute)
  if (review.reply) statuses.push(replyStatus(review.reply))

  return statuses.length > 0 ? statuses : ['published']
}
