import { isAgencyManager, isAgencyStaff } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'
import { detectReviewContentFlags } from '@shared/contracts/reviews/review-content-filter'

import type { ReviewActor } from '../types/review-application'
import type {
  ReceivedReviewPermissions,
  ReceivedReviewRecord,
  ReceivedReviewSubject,
  ReceivedReviewsScope,
  ReplyFilterResult,
  ReviewReplyRecord,
  ReviewResponseTarget,
} from '../types/review-moderation'
import {
  ReviewDisputeExistsError,
  ReviewLockedByModerationError,
  ReviewNotFoundError,
  ReviewReplyEditWindowClosedError,
  ReviewReplyExistsError,
  ReviewReplyNotAllowedError,
  ReviewReplyNotFoundError,
} from './errors'
import { reviewEditDeadline } from './review-policy'
import {
  PUBLIC_COMMENT_SUBJECT_TYPES,
  countsInRating,
  isCommentPublic,
  isPublicCommentSubject,
} from './review-visibility'

export function isVisibleToSubject(actor: ReviewActor, target: ReviewResponseTarget): boolean {
  return (
    target.tenantId === actor.tenantId &&
    isPublicCommentSubject(target.subject.type) &&
    countsInRating(target)
  )
}

export function canReplyAs(actor: ReviewActor, target: ReviewResponseTarget): boolean {
  if (target.subject.type === 'AGENCY') return isAgencyManager(actor.role)
  if (target.subject.type !== 'BROKER') return false

  return (
    target.subject.id === actor.userId || (isAgencyManager(actor.role) && !target.subjectActive)
  )
}

export function canDisputeAs(actor: ReviewActor, target: ReviewResponseTarget): boolean {
  if (target.subject.type === 'AGENCY') return isAgencyManager(actor.role)
  if (target.subject.type !== 'BROKER') return false

  return target.subject.id === actor.userId || isAgencyManager(actor.role)
}

export function replyEditDeadline(reply: Pick<ReviewReplyRecord, 'createdAt'>): Date {
  return reviewEditDeadline(reply.createdAt)
}

function isReplyEditable(reply: ReviewReplyRecord | null, now: Date): reply is ReviewReplyRecord {
  return reply !== null && reply.moderationStatus !== 'REMOVED' && now < replyEditDeadline(reply)
}

function isReplyAuthor(actor: ReviewActor, reply: ReviewReplyRecord | null): boolean {
  return reply !== null && reply.authorUserId === actor.userId
}

function assertVisible<Target extends ReviewResponseTarget>(
  actor: ReviewActor,
  target: Target | null,
): asserts target is Target {
  if (!target || !isVisibleToSubject(actor, target)) throw new ReviewNotFoundError()
}

function assertReplyTarget<Target extends ReviewResponseTarget>(
  actor: ReviewActor,
  target: Target | null,
): asserts target is Target {
  assertVisible(actor, target)
  if (!canReplyAs(actor, target)) throw new ForbiddenError()
  if (!isCommentPublic(target)) throw new ReviewReplyNotAllowedError()
}

export function assertCanCreateReply(
  actor: ReviewActor,
  target: ReceivedReviewRecord | null,
): asserts target is ReceivedReviewRecord {
  assertReplyTarget(actor, target)
  if (target.reply) throw new ReviewReplyExistsError()
}

export function assertCanEditReply(
  actor: ReviewActor,
  target: ReceivedReviewRecord | null,
  now: Date,
): asserts target is ReceivedReviewRecord & { reply: ReviewReplyRecord } {
  assertReplyTarget(actor, target)
  if (!target.reply) throw new ReviewReplyNotFoundError()
  if (!isReplyAuthor(actor, target.reply)) throw new ForbiddenError()
  if (target.reply.moderationStatus === 'REMOVED') throw new ReviewLockedByModerationError()
  if (!isReplyEditable(target.reply, now)) throw new ReviewReplyEditWindowClosedError()
}

export function assertCanDispute(
  actor: ReviewActor,
  target: ReceivedReviewRecord | null,
): asserts target is ReceivedReviewRecord {
  assertVisible(actor, target)
  if (!canDisputeAs(actor, target)) throw new ForbiddenError()
  if (target.dispute) throw new ReviewDisputeExistsError()
}

export function receivedReviewPermissions(
  actor: ReviewActor,
  review: ReceivedReviewRecord,
  now: Date,
): ReceivedReviewPermissions {
  const replyAllowed = canReplyAs(actor, review) && isCommentPublic(review)
  return {
    reply: replyAllowed && review.reply === null,
    editReply:
      replyAllowed && isReplyAuthor(actor, review.reply) && isReplyEditable(review.reply, now),
    dispute: canDisputeAs(actor, review) && review.dispute === null,
  }
}

export function filterReviewReply(body: string): ReplyFilterResult {
  const contentFlags = detectReviewContentFlags(body)
  return { contentFlags, moderationStatus: contentFlags.length > 0 ? 'PENDING' : 'APPROVED' }
}

export function receivedReviewsScope(
  actor: ReviewActor,
  subject: ReceivedReviewSubject,
): ReceivedReviewsScope {
  if (subject === 'agency') {
    if (!isAgencyManager(actor.role)) throw new ForbiddenError()
    return {
      tenantId: actor.tenantId,
      subjectTypes: [...PUBLIC_COMMENT_SUBJECT_TYPES],
      subjectBrokerId: null,
    }
  }
  if (!isAgencyStaff(actor.role)) throw new ForbiddenError()
  return { tenantId: actor.tenantId, subjectTypes: ['BROKER'], subjectBrokerId: actor.userId }
}
