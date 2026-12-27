import {
  REVIEW_MODERATION_ACTIONS,
  moderationReasonsFor,
  type ReviewModerationAction,
  type ReviewModerationReason,
  type ReviewModerationStatus,
} from '@shared/contracts/reviews/review-moderation'
import { REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'
import type { ReviewChipTone } from '@shared/types/review-list'

import type {
  ReviewModerationChoice,
  ReviewModerationCriterion,
  ReviewModerationDetail,
  ReviewModerationGroupMember,
  ReviewModerationSubject,
  ReviewModerationQueueItem,
  ReviewModerationQueueReason,
  ReviewModerationTab,
} from '../types/review-moderation'

export const reviewModerationStatusTones: Record<ReviewModerationStatus, ReviewChipTone> = {
  PENDING: 'neutral',
  APPROVED: 'success',
  COMMENT_HIDDEN: 'warning',
  REMOVED: 'error',
}

export const reviewModerationReasonTones: Record<
  ReviewModerationQueueReason['kind'],
  ReviewChipTone
> = {
  FILTER: 'error',
  REPLY_FILTER: 'error',
  DISPUTE: 'warning',
  REPORTS: 'error',
}

export function defaultModerationReason(
  action: ReviewModerationAction,
): ReviewModerationReason | null {
  const reasons = moderationReasonsFor(action)
  return reasons.length === 1 ? reasons[0] : null
}

export function reviewModerationQueueDate(
  item: ReviewModerationQueueItem,
  tab: ReviewModerationTab,
): string {
  return tab === 'decided' && item.lastDecision ? item.lastDecision.createdAt : item.since
}

export function isReviewModerationCriterion(value: string): value is ReviewModerationCriterion {
  return (REVIEW_CRITERIA as readonly string[]).includes(value)
}

const REPLY_ACTIONS: readonly ReviewModerationAction[] = ['APPROVE_REPLY', 'REMOVE_REPLY']

export function reviewModerationQueueSubjects(
  item: ReviewModerationQueueItem,
): readonly ReviewModerationSubject[] {
  return item.subjects.length > 0
    ? item.subjects
    : [{ reviewId: item.reviewId, subjectType: item.subjectType, subjectName: item.subjectName }]
}

export function reviewModerationMembers(
  detail: ReviewModerationDetail,
): readonly ReviewModerationGroupMember[] {
  if (detail.group.length > 0) return detail.group

  return [
    {
      reviewId: detail.reviewId,
      subjectType: detail.subjectType,
      subjectName: detail.subjectName,
      moderationStatus: detail.moderationStatus,
      reply: detail.reply,
      dispute: detail.dispute,
      reports: detail.reports,
      pendingReports: detail.pendingReports,
      decisions: detail.decisions,
      allowedActions: detail.allowedActions.filter((action) => REPLY_ACTIONS.includes(action)),
    },
  ]
}

export function reviewModerationChoices(detail: ReviewModerationDetail): ReviewModerationChoice[] {
  const reviewChoices = REVIEW_MODERATION_ACTIONS.filter(
    (action) => !REPLY_ACTIONS.includes(action) && detail.allowedActions.includes(action),
  ).map((action) => ({ key: action, reviewId: detail.reviewId, subject: null, action }))
  const replyChoices = reviewModerationMembers(detail).flatMap((member) =>
    REVIEW_MODERATION_ACTIONS.filter(
      (action) => REPLY_ACTIONS.includes(action) && member.allowedActions.includes(action),
    ).map((action) => ({
      key: `${member.reviewId}:${action}`,
      reviewId: member.reviewId,
      subject: {
        reviewId: member.reviewId,
        subjectType: member.subjectType,
        subjectName: member.subjectName,
      },
      action,
    })),
  )

  return [...reviewChoices, ...replyChoices]
}
