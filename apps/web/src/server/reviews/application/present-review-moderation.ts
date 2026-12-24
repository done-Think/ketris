import {
  allowedModerationActions,
  allowedReplyActions,
  groupModerationReports,
  moderationExcerpt,
  moderationQueueReasons,
  moderationStateOf,
  pendingReports,
} from '../domain/review-moderation'
import { singleReviewScore } from '../domain/review-rating'
import type {
  ModerationDecisionRecord,
  ModerationGroupMemberView,
  ModerationGroupRecord,
  ModerationQueueEntry,
  ModerationQueueItemView,
  ModerationReviewDetailRecord,
  ModerationReviewDetailView,
  ModerationReviewRecord,
  ModerationSubjectView,
} from '../types/review-moderation'
import { presentDispute } from './present-received-review'

export const MODERATION_SUBJECT_SEPARATOR = ' · '

function subjectOf(review: ModerationReviewRecord): ModerationSubjectView {
  return { reviewId: review.id, subjectType: review.subjectType, subjectName: review.subjectName }
}

function latestDecision(group: ModerationGroupRecord): ModerationDecisionRecord | null {
  return group.members
    .flatMap(({ decisions }) => decisions.slice(0, 1))
    .reduce<ModerationDecisionRecord | null>(
      (latest, decision) => (latest && latest.createdAt >= decision.createdAt ? latest : decision),
      null,
    )
}

export function presentModerationQueueItem(entry: ModerationQueueEntry): ModerationQueueItemView {
  const { group } = entry
  const { primary } = group
  return {
    reviewId: primary.id,
    tenantName: primary.tenantName,
    subjectType: primary.subjectType,
    subjectName: group.members
      .map(({ subjectName }) => subjectName)
      .join(MODERATION_SUBJECT_SEPARATOR),
    subjects: group.members.map(subjectOf),
    reviewerType: primary.reviewerType,
    score: singleReviewScore(primary.scores),
    excerpt: moderationExcerpt(primary.comment),
    reasons: moderationQueueReasons(group),
    since: entry.since,
    moderationStatus: primary.moderationStatus,
    lastDecision: latestDecision(group),
  }
}

function presentGroupMember(
  group: ModerationGroupRecord,
  member: ModerationReviewRecord,
): ModerationGroupMemberView {
  return {
    ...subjectOf(member),
    moderationStatus: member.moderationStatus,
    reply: member.reply,
    dispute: member.dispute ? presentDispute(member.dispute) : null,
    reports: groupModerationReports(member.reports),
    pendingReports: pendingReports(member.reports),
    decisions: member.decisions,
    allowedActions: allowedReplyActions(moderationStateOf(group, member)),
  }
}

export function presentModerationDetail(
  group: ModerationGroupRecord<ModerationReviewDetailRecord>,
): ModerationReviewDetailView {
  const review = group.primary
  return {
    reviewId: review.id,
    tenantName: review.tenantName,
    subjectType: review.subjectType,
    subjectName: review.subjectName,
    authorName: review.authorName,
    reviewerType: review.reviewerType,
    source: review.source,
    scores: review.scores,
    score: singleReviewScore(review.scores),
    comment: review.comment,
    contentFlags: review.contentFlags,
    commentVisibility: review.commentVisibility,
    moderationStatus: review.moderationStatus,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    reply: review.reply,
    dispute: review.dispute ? presentDispute(review.dispute) : null,
    reports: groupModerationReports(review.reports),
    pendingReports: pendingReports(review.reports),
    decisions: review.decisions,
    allowedActions: allowedModerationActions(moderationStateOf(group)),
    group: group.members.map((member) => presentGroupMember(group, member)),
  }
}
