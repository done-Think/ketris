import {
  REVIEW_MODERATION_ACTIONS,
  REVIEW_REPORT_REASONS,
} from '@shared/contracts/reviews/review-moderation'

import type {
  ModerationGroupRecord,
  ModerationMemberChange,
  ModerationPlan,
  ModerationQueueReason,
  ModerationReportGroup,
  ModerationReportRecord,
  ModerationReviewRecord,
  ModerationState,
  ModerationTransition,
  ReviewContentFlag,
  ReviewModeratedOutcome,
  ReviewModerationAction,
  ReviewModerationStatus,
  ReviewReportReason,
} from '../types/review-moderation'
import { ReviewNothingToModerateError } from './errors'
import { receivedNoticeMoment } from './review-visibility'

export const REVIEW_MODERATION_EXCERPT_LENGTH = 160

const ACCEPTING_ACTIONS: readonly ReviewModerationAction[] = ['HIDE_COMMENT', 'REMOVE']

const AUTHOR_OUTCOMES: Partial<Record<ReviewModerationAction, ReviewModeratedOutcome>> = {
  APPROVE: 'published',
  HIDE_COMMENT: 'commentHidden',
  REMOVE: 'removed',
}

function reviewActions(state: ModerationState): ReviewModerationAction[] {
  const hasOpenComplaint = state.openDispute || state.pendingReports > 0
  const hide: ReviewModerationAction[] = state.hasComment ? ['HIDE_COMMENT'] : []

  if (state.moderationStatus === 'PENDING') return ['APPROVE', ...hide, 'REMOVE']
  if (!hasOpenComplaint) return []
  if (state.moderationStatus === 'APPROVED') return ['KEEP', ...hide, 'REMOVE']
  if (state.moderationStatus === 'COMMENT_HIDDEN') return ['KEEP', 'REMOVE']
  return []
}

function replyActions(state: ModerationState): ReviewModerationAction[] {
  return state.replyStatus === 'PENDING' && state.moderationStatus === 'APPROVED'
    ? ['APPROVE_REPLY', 'REMOVE_REPLY']
    : []
}

function inActionOrder(actions: readonly ReviewModerationAction[]): ReviewModerationAction[] {
  return REVIEW_MODERATION_ACTIONS.filter((action) => actions.includes(action))
}

export function allowedModerationActions(state: ModerationState): ReviewModerationAction[] {
  return inActionOrder([...reviewActions(state), ...replyActions(state)])
}

export function allowedReplyActions(state: ModerationState): ReviewModerationAction[] {
  return inActionOrder(replyActions(state))
}

function nextReviewStatus(
  action: ReviewModerationAction,
  current: ReviewModerationStatus,
): ReviewModerationStatus | null {
  if (action === 'APPROVE') return 'APPROVED'
  if (action === 'KEEP') return current
  if (action === 'HIDE_COMMENT') return 'COMMENT_HIDDEN'
  if (action === 'REMOVE') return 'REMOVED'
  return null
}

export function moderationTransition(
  state: ModerationState,
  action: ReviewModerationAction,
): ModerationTransition {
  if (!allowedModerationActions(state).includes(action)) throw new ReviewNothingToModerateError()

  const reviewStatus = nextReviewStatus(action, state.moderationStatus)
  return {
    reviewStatus,
    replyStatus:
      action === 'APPROVE_REPLY' ? 'APPROVED' : action === 'REMOVE_REPLY' ? 'REMOVED' : null,
    disputeOutcome:
      reviewStatus === null ? null : ACCEPTING_ACTIONS.includes(action) ? 'ACCEPTED' : 'REJECTED',
  }
}

export function hasOpenDispute(review: Pick<ModerationReviewRecord, 'dispute'>): boolean {
  return review.dispute !== null && review.dispute.decidedAt === null
}

export function pendingReports(reports: readonly ModerationReportRecord[]): number {
  return reports.filter(({ resolvedAt }) => resolvedAt === null).length
}

export function moderationStateOf(
  group: ModerationGroupRecord,
  target: ModerationReviewRecord = group.primary,
): ModerationState {
  return {
    moderationStatus: target.moderationStatus,
    hasComment: group.primary.comment !== null,
    replyStatus: target.reply?.moderationStatus ?? null,
    openDispute: group.members.some(hasOpenDispute),
    pendingReports: group.members.reduce(
      (total, member) => total + pendingReports(member.reports),
      0,
    ),
  }
}

function memberChange(
  member: ModerationReviewRecord,
  changes: Pick<ModerationMemberChange, 'reviewStatus' | 'replyStatus' | 'disputeOutcome'>,
  now: Date,
): ModerationMemberChange {
  const reviewLevel = changes.reviewStatus !== null
  return {
    reviewId: member.id,
    previousStatus: member.moderationStatus,
    previousUpdatedAt: member.updatedAt,
    previousReplyUpdatedAt: member.reply?.updatedAt ?? null,
    ...changes,
    resolvedReportIds: reviewLevel
      ? member.reports.filter(({ resolvedAt }) => resolvedAt === null).map(({ id }) => id)
      : [],
    receivedNoticeAt:
      reviewLevel && member.receivedNoticeAt === null
        ? receivedNoticeMoment(
            member.subjectType,
            changes.reviewStatus ?? member.moderationStatus,
            now,
          )
        : null,
  }
}

export function moderationPlan(
  group: ModerationGroupRecord,
  targetId: string,
  action: ReviewModerationAction,
  now: Date,
): ModerationPlan {
  const target = group.members.find(({ id }) => id === targetId) ?? group.primary
  const transition = moderationTransition(moderationStateOf(group, target), action)

  if (transition.reviewStatus === null)
    return {
      targetId: target.id,
      changes: [
        memberChange(
          target,
          { reviewStatus: null, replyStatus: transition.replyStatus, disputeOutcome: null },
          now,
        ),
      ],
      authorOutcome: null,
      resultStatus: target.moderationStatus,
    }

  const discardsReply = ACCEPTING_ACTIONS.includes(action)
  return {
    targetId: target.id,
    changes: group.members.map((member) =>
      memberChange(
        member,
        {
          reviewStatus: action === 'KEEP' ? member.moderationStatus : transition.reviewStatus,
          replyStatus:
            discardsReply && member.reply?.moderationStatus === 'PENDING' ? 'REMOVED' : null,
          disputeOutcome: hasOpenDispute(member) ? transition.disputeOutcome : null,
        },
        now,
      ),
    ),
    authorOutcome: AUTHOR_OUTCOMES[action] ?? null,
    resultStatus: transition.reviewStatus,
  }
}

function reasonsInOrder(reasons: readonly ReviewReportReason[]): ReviewReportReason[] {
  return REVIEW_REPORT_REASONS.filter((reason) => reasons.includes(reason))
}

function flagsOf(reviews: readonly { contentFlags: ReviewContentFlag[] }[]): ReviewContentFlag[] {
  return [...new Set(reviews.flatMap(({ contentFlags }) => contentFlags))]
}

function pendingReplies(group: ModerationGroupRecord) {
  return group.members.flatMap((member) =>
    member.reply?.moderationStatus === 'PENDING' && member.moderationStatus === 'APPROVED'
      ? [member.reply]
      : [],
  )
}

export function moderationQueueReasons(group: ModerationGroupRecord): ModerationQueueReason[] {
  const reasons: ModerationQueueReason[] = []
  if (group.primary.moderationStatus === 'PENDING')
    reasons.push({ kind: 'FILTER', flags: group.primary.contentFlags })
  const replies = pendingReplies(group)
  if (replies.length > 0) reasons.push({ kind: 'REPLY_FILTER', flags: flagsOf(replies) })
  const disputes = reasonsInOrder(
    group.members.flatMap(({ dispute }) =>
      dispute && dispute.decidedAt === null ? [dispute.reason] : [],
    ),
  )
  for (const reason of disputes) reasons.push({ kind: 'DISPUTE', reason })
  const open = group.members.flatMap(({ reports }) =>
    reports.filter(({ resolvedAt }) => resolvedAt === null),
  )
  if (open.length > 0)
    reasons.push({
      kind: 'REPORTS',
      count: open.length,
      reasons: reasonsInOrder(open.map(({ reason }) => reason)),
    })
  return reasons
}

export function groupModerationReports(
  reports: readonly ModerationReportRecord[],
): ModerationReportGroup[] {
  return REVIEW_REPORT_REASONS.flatMap((reason) => {
    const ofReason = reports.filter((report) => report.reason === reason)
    if (ofReason.length === 0) return []
    return [
      {
        reason,
        count: ofReason.length,
        details: ofReason.flatMap(({ details }) => (details ? [details] : [])),
      },
    ]
  })
}

export function moderationExcerpt(comment: string | null): string | null {
  if (comment === null) return null
  const characters = Array.from(comment)
  if (characters.length <= REVIEW_MODERATION_EXCERPT_LENGTH) return comment
  return `${characters.slice(0, REVIEW_MODERATION_EXCERPT_LENGTH).join('').trimEnd()}…`
}

export function moderationGroupOf<Primary extends ModerationReviewRecord>(
  primary: Primary,
  members: readonly ModerationReviewRecord[],
): ModerationGroupRecord<Primary> {
  const others = members.filter(({ id }) => id !== primary.id)
  return { primary, members: [primary, ...others] }
}
