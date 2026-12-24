import { reviewerTypeOf } from '../domain/public-review-summary'
import type {
  ModerationDecisionRecord,
  ModerationReviewDetailRecord,
  ModerationReviewRecord,
  PublicCommentSubjectType,
  PublicReviewCommentRecord,
  ReceivedReviewRecord,
  ReviewModerationStatus,
  ReviewReplyStatus,
} from '../types/review-moderation'
import type {
  ModerationDecisionRow,
  ModerationDetailRow,
  ModerationReviewRow,
  PublicCommentRow,
  ReceivedReviewRow,
} from '../types/review-persistence'
import { toReviewRecord } from './review-mapper'

export function replyStatusOf(status: ReviewModerationStatus): ReviewReplyStatus {
  if (status === 'COMMENT_HIDDEN') throw new Error('Review reply with a review-only status.')
  return status
}

export function publicSubjectTypeOf(subjectType: string): PublicCommentSubjectType {
  if (subjectType !== 'AGENCY' && subjectType !== 'BROKER')
    throw new Error('Public review comment of a subject that cannot be public.')
  return subjectType
}

export function toReceivedReviewRecord(row: ReceivedReviewRow): ReceivedReviewRecord {
  return {
    ...toReviewRecord(row),
    reviewerType: row.reviewerType,
    subjectName: row.subjectType === 'BROKER' ? (row.subjectBroker?.name ?? '') : row.tenant.name,
    subjectActive: row.subjectBroker?.active ?? true,
    reply: row.reply
      ? { ...row.reply, moderationStatus: replyStatusOf(row.reply.moderationStatus) }
      : null,
    dispute: row.dispute,
  }
}

export function toPublicCommentRecord(row: PublicCommentRow): PublicReviewCommentRecord {
  const reply = row.reply?.moderationStatus === 'APPROVED' ? row.reply : null
  return {
    id: row.id,
    subjectType: publicSubjectTypeOf(row.subjectType),
    subjectBrokerId: row.subjectBrokerId,
    reviewerType: row.reviewerType,
    sourceType: row.sourceType,
    scores: row.scores,
    comment: row.comment ?? '',
    createdAt: row.createdAt,
    edited: row.auditEvents.length > 0,
    reply: reply
      ? { authorUserId: reply.authorUserId, body: reply.body, createdAt: reply.createdAt }
      : null,
  }
}

export function toDecisionRecord(row: ModerationDecisionRow): ModerationDecisionRecord {
  return {
    id: row.id,
    moderatorName: row.moderator.name,
    action: row.action,
    reason: row.reason,
    note: row.note,
    previousStatus: row.previousStatus,
    createdAt: row.createdAt,
  }
}

export function toModerationReviewRecord(row: ModerationReviewRow): ModerationReviewRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenant.name,
    invitationId: row.invitationId,
    subjectType: row.subjectType,
    subjectName: row.subjectType === 'BROKER' ? (row.subjectBroker?.name ?? '') : row.tenant.name,
    reviewerType: reviewerTypeOf(row),
    sourceType: row.sourceType,
    scores: row.scores,
    comment: row.comment,
    contentFlags: row.contentFlags,
    commentVisibility: row.commentVisibility,
    moderationStatus: row.moderationStatus,
    receivedNoticeAt: row.receivedNoticeAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reply: row.reply
      ? { ...row.reply, moderationStatus: replyStatusOf(row.reply.moderationStatus) }
      : null,
    dispute: row.dispute,
    reports: row.reports,
    decisions: row.moderationDecisions.map(toDecisionRecord),
  }
}

export function toModerationDetailRecord(row: ModerationDetailRow): ModerationReviewDetailRecord {
  const visit = row.sourceType === 'VISIT'
  return {
    ...toModerationReviewRecord(row),
    authorName: row.author?.name ?? row.invitation?.recipientName ?? null,
    source: {
      type: row.sourceType,
      occurredAt: visit
        ? (row.sourceVisit?.start ?? null)
        : (row.sourceContract?.startDate ?? null),
      label: visit ? (row.invitation?.propertyLabel ?? null) : (row.sourceContract?.code ?? null),
      status: visit ? (row.sourceVisit?.status ?? null) : (row.sourceContract?.status ?? null),
    },
  }
}
