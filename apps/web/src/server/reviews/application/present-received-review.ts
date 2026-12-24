import { reviewerTypeOf } from '../domain/public-review-summary'
import { singleReviewScore } from '../domain/review-rating'
import { receivedReviewPermissions, replyEditDeadline } from '../domain/review-response-policy'
import { commentShownToSubject, isCommentPublic } from '../domain/review-visibility'
import type { ReviewActor } from '../types/review-application'
import type {
  PublicReplyAuthor,
  PublicReviewCommentRecord,
  PublicReviewCommentView,
  ReceivedReviewRecord,
  ReceivedReviewView,
  ReviewDisputeRecord,
  ReviewDisputeView,
  ReviewReplyRecord,
  ReviewReplyView,
} from '../types/review-moderation'

export function presentReply(reply: ReviewReplyRecord): ReviewReplyView {
  return {
    body: reply.body,
    moderationStatus: reply.moderationStatus,
    createdAt: reply.createdAt,
    updatedAt: reply.updatedAt,
    editableUntil: replyEditDeadline(reply),
  }
}

export function presentDispute(dispute: ReviewDisputeRecord): ReviewDisputeView {
  return {
    reason: dispute.reason,
    details: dispute.details,
    createdAt: dispute.createdAt,
    decidedAt: dispute.decidedAt,
    outcome: dispute.outcome,
  }
}

export function presentReceivedReview(
  actor: ReviewActor,
  review: ReceivedReviewRecord,
  now: Date,
): ReceivedReviewView {
  return {
    id: review.id,
    subjectType: review.subject.type,
    subjectName: review.subjectName,
    reviewerType: reviewerTypeOf({
      reviewerType: review.reviewerType,
      sourceType: review.source.type,
    }),
    sourceType: review.source.type,
    score: singleReviewScore(review.scores),
    ...commentShownToSubject(review),
    commentPublic: isCommentPublic(review),
    createdAt: review.createdAt,
    reply: review.reply ? presentReply(review.reply) : null,
    dispute: review.dispute ? presentDispute(review.dispute) : null,
    permissions: receivedReviewPermissions(actor, review, now),
  }
}

function publicReplyAuthor(review: PublicReviewCommentRecord): PublicReplyAuthor {
  return review.subjectType === 'BROKER' && review.reply?.authorUserId === review.subjectBrokerId
    ? 'BROKER'
    : 'AGENCY'
}

export function presentPublicComment(review: PublicReviewCommentRecord): PublicReviewCommentView {
  return {
    id: review.id,
    reviewerType: reviewerTypeOf(review),
    sourceType: review.sourceType,
    score: singleReviewScore(review.scores),
    comment: review.comment,
    createdAt: review.createdAt,
    edited: review.edited,
    reply: review.reply
      ? {
          body: review.reply.body,
          createdAt: review.reply.createdAt,
          author: publicReplyAuthor(review),
        }
      : null,
  }
}
