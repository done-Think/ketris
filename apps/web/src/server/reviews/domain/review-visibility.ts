import { detectReviewContentFlags } from '@shared/contracts/reviews/review-content-filter'
import { PUBLIC_REVIEW_SUBJECT_TYPES } from '@shared/contracts/reviews/review-moderation'

import type { ReviewRecord, ReviewSubjectType } from '../types/review-application'
import type {
  PublicCommentSubjectType,
  ReviewCommentFacts,
  ReviewFilterResult,
  ReviewModerationChange,
  ReviewModerationFields,
  ReviewModerationStatus,
  ReviewVisibilityFacts,
  SubjectCommentView,
} from '../types/review-moderation'
import { ReviewLockedByModerationError } from './errors'

export const RATED_MODERATION_STATUSES = [
  'APPROVED',
  'COMMENT_HIDDEN',
] as const satisfies readonly ReviewModerationStatus[]

export const PUBLIC_COMMENT_SUBJECT_TYPES = PUBLIC_REVIEW_SUBJECT_TYPES

const MODERATION_STATUS_PRIORITY: readonly ReviewModerationStatus[] = [
  'PENDING',
  'REMOVED',
  'COMMENT_HIDDEN',
  'APPROVED',
]

export function isPublicCommentSubject(
  subjectType: ReviewSubjectType,
): subjectType is PublicCommentSubjectType {
  return PUBLIC_COMMENT_SUBJECT_TYPES.some((type) => type === subjectType)
}

export function isRatedStatus(status: ReviewModerationStatus): boolean {
  return RATED_MODERATION_STATUSES.some((rated) => rated === status)
}

export function countsInRating(review: ReviewVisibilityFacts): boolean {
  return review.status === 'PUBLISHED' && isRatedStatus(review.moderationStatus)
}

export function receivedNoticeMoment(
  subjectType: ReviewSubjectType,
  status: ReviewModerationStatus,
  now: Date,
): Date | null {
  return isPublicCommentSubject(subjectType) && isRatedStatus(status) ? now : null
}

export function isCommentPublic(review: ReviewCommentFacts): boolean {
  return (
    countsInRating(review) &&
    review.moderationStatus === 'APPROVED' &&
    review.commentVisibility === 'PUBLIC' &&
    review.comment !== null &&
    isPublicCommentSubject(review.subject.type)
  )
}

export function commentShownToSubject(
  review: Pick<ReviewRecord, 'moderationStatus' | 'comment'>,
): SubjectCommentView {
  const hidden = review.moderationStatus === 'COMMENT_HIDDEN'
  return {
    comment: hidden ? null : review.comment,
    commentHidden: hidden && review.comment !== null,
  }
}

export function filterReviewComment(comment: string | null): ReviewFilterResult {
  const contentFlags = detectReviewContentFlags(comment)
  return { contentFlags, moderationStatus: contentFlags.length > 0 ? 'PENDING' : 'APPROVED' }
}

export function newReviewModeration(
  subjectType: ReviewSubjectType,
  comment: string | null,
  now: Date,
): ReviewModerationFields {
  if (!isPublicCommentSubject(subjectType))
    return {
      commentVisibility: 'TENANT_ONLY',
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: null,
    }

  const filtered = filterReviewComment(comment)
  return {
    commentVisibility: 'PUBLIC',
    ...filtered,
    receivedNoticeAt: receivedNoticeMoment(subjectType, filtered.moderationStatus, now),
  }
}

export function isLockedByModeration(
  review: Pick<ReviewRecord, 'moderatedAt' | 'openDispute'>,
): boolean {
  return review.moderatedAt !== null || review.openDispute
}

export function editedReviewModeration(
  review: Pick<
    ReviewRecord,
    'moderatedAt' | 'openDispute' | 'commentVisibility' | 'receivedNoticeAt' | 'subject'
  >,
  comment: string | null,
  now: Date,
): ReviewModerationChange {
  if (isLockedByModeration(review)) throw new ReviewLockedByModerationError()
  const filtered: ReviewFilterResult =
    review.commentVisibility === 'PUBLIC'
      ? filterReviewComment(comment)
      : { contentFlags: [], moderationStatus: 'APPROVED' }

  return {
    ...filtered,
    receivedNoticeAt:
      review.receivedNoticeAt ??
      receivedNoticeMoment(review.subject.type, filtered.moderationStatus, now),
  }
}

export function combinedModerationStatus(
  statuses: readonly ReviewModerationStatus[],
): ReviewModerationStatus | null {
  return MODERATION_STATUS_PRIORITY.find((status) => statuses.includes(status)) ?? null
}
