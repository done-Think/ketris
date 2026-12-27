import type { Prisma } from '@prisma/client'

const scoresSelect = {
  select: { criterion: true, score: true },
  orderBy: { criterion: 'asc' },
} satisfies Prisma.Review$scoresArgs

export const reviewDisputeSelect = {
  requestedById: true,
  reason: true,
  details: true,
  outcome: true,
  decidedAt: true,
  createdAt: true,
} satisfies Prisma.ReviewDisputeSelect

export const reviewReplySelect = {
  authorUserId: true,
  body: true,
  contentFlags: true,
  moderationStatus: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ReviewReplySelect

export const receivedReviewInclude = {
  scores: scoresSelect,
  tenant: { select: { name: true } },
  subjectBroker: { select: { name: true, active: true } },
  reply: { select: reviewReplySelect },
  dispute: { select: reviewDisputeSelect },
} satisfies Prisma.ReviewInclude

export const publicCommentSelect = {
  id: true,
  subjectType: true,
  subjectBrokerId: true,
  reviewerType: true,
  sourceType: true,
  comment: true,
  createdAt: true,
  scores: scoresSelect,
  reply: { select: { authorUserId: true, body: true, createdAt: true, moderationStatus: true } },
  auditEvents: { where: { action: 'UPDATED' }, select: { id: true }, take: 1 },
} satisfies Prisma.ReviewSelect

export const moderationDecisionSelect = {
  id: true,
  action: true,
  reason: true,
  note: true,
  previousStatus: true,
  createdAt: true,
  moderator: { select: { name: true } },
} satisfies Prisma.ReviewModerationDecisionSelect

export const moderationReviewSelect = {
  id: true,
  tenantId: true,
  invitationId: true,
  subjectType: true,
  reviewerType: true,
  sourceType: true,
  comment: true,
  contentFlags: true,
  commentVisibility: true,
  moderationStatus: true,
  receivedNoticeAt: true,
  createdAt: true,
  updatedAt: true,
  tenant: { select: { name: true } },
  subjectBroker: { select: { name: true } },
  scores: scoresSelect,
  reply: { select: { body: true, contentFlags: true, moderationStatus: true, updatedAt: true } },
  dispute: { select: reviewDisputeSelect },
  reports: {
    select: { id: true, reason: true, details: true, resolvedAt: true },
    orderBy: { createdAt: 'asc' },
  },
  moderationDecisions: {
    select: moderationDecisionSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  },
} satisfies Prisma.ReviewSelect

export const moderationDetailSelect = {
  ...moderationReviewSelect,
  author: { select: { name: true } },
  invitation: { select: { recipientName: true, propertyLabel: true } },
  sourceVisit: { select: { start: true, status: true } },
  sourceContract: { select: { code: true, startDate: true, status: true } },
} satisfies Prisma.ReviewSelect
