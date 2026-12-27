import { vi } from 'vitest'

import type { PublicReviewCommentRepository } from '../../application/ports/public-review-comment-repository.port'
import type { ReviewModerationRepository } from '../../application/ports/review-moderation-repository.port'
import type { ReviewResponseRepository } from '../../application/ports/review-response-repository.port'
import type { ReviewActor } from '../../types/review-application'
import { moderationGroupOf } from '../../domain/review-moderation'
import type {
  ModerationGroupRecord,
  ModerationReviewDetailRecord,
  ModerationReviewRecord,
  ReceivedReviewRecord,
  ReviewDisputeRecord,
  ReviewReplyRecord,
} from '../../types/review-moderation'
import { storedReview } from './review'

export const replyCreatedAt = new Date('2026-12-11T12:00:00.000Z')
export const lastReplyEditMoment = new Date('2026-12-19T02:59:59.999Z')
export const replyEditClosedAt = new Date('2026-12-19T03:00:00.000Z')

export const owner: ReviewActor = { userId: 'owner-1', role: 'OWNER', tenantId: 'tenant-1' }
export const broker: ReviewActor = { userId: 'broker-1', role: 'AGENT', tenantId: 'tenant-1' }
export const otherBroker: ReviewActor = { userId: 'broker-2', role: 'AGENT', tenantId: 'tenant-1' }
export const tenantRenter: ReviewActor = {
  userId: 'renter-1',
  role: 'RENTER',
  tenantId: 'tenant-1',
}
export const landlord: ReviewActor = {
  userId: 'landlord-1',
  role: 'PROPERTY_OWNER',
  tenantId: 'tenant-1',
}
export const otherTenantOwner: ReviewActor = {
  userId: 'owner-9',
  role: 'OWNER',
  tenantId: 'tenant-9',
}

export function storedReply(overrides: Partial<ReviewReplyRecord> = {}): ReviewReplyRecord {
  return {
    authorUserId: 'owner-1',
    body: 'Obrigado pela visita!',
    contentFlags: [],
    moderationStatus: 'APPROVED',
    createdAt: replyCreatedAt,
    updatedAt: replyCreatedAt,
    ...overrides,
  }
}

export function storedDispute(overrides: Partial<ReviewDisputeRecord> = {}): ReviewDisputeRecord {
  return {
    requestedById: 'owner-1',
    reason: 'FAKE',
    details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
    outcome: null,
    decidedAt: null,
    createdAt: replyCreatedAt,
    ...overrides,
  }
}

export function receivedReview(
  overrides: Partial<ReceivedReviewRecord> = {},
): ReceivedReviewRecord {
  return {
    ...storedReview({
      id: 'review-1',
      authorUserId: null,
      authorRole: 'RENTER',
      subject: { type: 'AGENCY', id: 'tenant-1' },
      source: { type: 'VISIT', id: 'visit-1' },
      comment: 'Atendimento atencioso.',
      scores: [{ criterion: 'SERVICE', score: 4 }],
      commentVisibility: 'PUBLIC',
      createdAt: new Date('2026-12-10T12:00:00.000Z'),
      updatedAt: new Date('2026-12-10T12:00:00.000Z'),
    }),
    reviewerType: 'VISITOR',
    subjectName: 'Morada Prime',
    subjectActive: true,
    reply: null,
    dispute: null,
    ...overrides,
  }
}

export function brokerReview(overrides: Partial<ReceivedReviewRecord> = {}): ReceivedReviewRecord {
  return receivedReview({
    id: 'review-2',
    subject: { type: 'BROKER', id: 'broker-1' },
    subjectName: 'Rui Corretor',
    ...overrides,
  })
}

export function createResponseRepository(
  review: ReceivedReviewRecord | null = receivedReview(),
  overrides: Partial<ReviewResponseRepository> = {},
): ReviewResponseRepository {
  return {
    listReceived: vi
      .fn()
      .mockResolvedValue({ items: review ? [review] : [], total: review ? 1 : 0 }),
    findReceived: vi.fn().mockResolvedValue(review),
    createReply: vi.fn<ReviewResponseRepository['createReply']>(async (reply) =>
      storedReply({
        authorUserId: reply.authorUserId,
        body: reply.body,
        contentFlags: reply.contentFlags,
        moderationStatus: reply.moderationStatus,
      }),
    ),
    updateReply: vi.fn<ReviewResponseRepository['updateReply']>(async (change) =>
      storedReply({
        body: change.body,
        contentFlags: change.contentFlags,
        moderationStatus: change.moderationStatus,
        updatedAt: new Date('2026-12-12T12:00:00.000Z'),
      }),
    ),
    createDispute: vi.fn<ReviewResponseRepository['createDispute']>(async (dispute) =>
      storedDispute({
        requestedById: dispute.requestedById,
        reason: dispute.reason,
        details: dispute.details,
      }),
    ),
    ...overrides,
  }
}

export function createPublicCommentRepository(
  overrides: Partial<PublicReviewCommentRepository> = {},
): PublicReviewCommentRepository {
  return {
    listPublicComments: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    findReportTarget: vi.fn().mockResolvedValue({
      reviewId: 'review-1',
      tenantId: 'tenant-1',
      subject: { type: 'AGENCY', id: 'tenant-1', tenantId: 'tenant-1' },
    }),
    hasReport: vi.fn().mockResolvedValue(false),
    createReport: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

export function moderationReview(
  overrides: Partial<ModerationReviewRecord> = {},
): ModerationReviewRecord {
  return {
    id: 'review-1',
    tenantId: 'tenant-1',
    tenantName: 'Morada Prime',
    invitationId: 'invitation-1',
    subjectType: 'AGENCY',
    subjectName: 'Morada Prime',
    reviewerType: 'VISITOR',
    sourceType: 'VISIT',
    scores: [{ criterion: 'SERVICE', score: 2 }],
    comment: 'Me liga no 11 98888-7777',
    contentFlags: ['PHONE'],
    commentVisibility: 'PUBLIC',
    moderationStatus: 'PENDING',
    receivedNoticeAt: null,
    createdAt: new Date('2026-12-10T12:00:00.000Z'),
    updatedAt: new Date('2026-12-10T12:00:00.000Z'),
    reply: null,
    dispute: null,
    reports: [],
    decisions: [],
    ...overrides,
  }
}

export function moderationDetail(
  overrides: Partial<ModerationReviewDetailRecord> = {},
): ModerationReviewDetailRecord {
  return {
    ...moderationReview(),
    authorName: 'Lia Souza',
    source: {
      type: 'VISIT',
      occurredAt: new Date('2026-12-09T13:00:00.000Z'),
      label: 'Apto 12',
      status: 'COMPLETED',
    },
    ...overrides,
  }
}

export function brokerModerationReview(
  overrides: Partial<ModerationReviewRecord> = {},
): ModerationReviewRecord {
  return moderationReview({
    id: 'review-2',
    subjectType: 'BROKER',
    subjectName: 'Rui Corretor',
    ...overrides,
  })
}

export function moderationGroup<Primary extends ModerationReviewRecord>(
  primary: Primary,
  ...others: ModerationReviewRecord[]
): ModerationGroupRecord<Primary> {
  return moderationGroupOf(primary, others)
}

export function createModerationRepository(
  group: ModerationGroupRecord | null = moderationGroup(moderationReview()),
  overrides: Partial<ReviewModerationRepository> = {},
): ReviewModerationRepository {
  return {
    listQueue: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    countPending: vi.fn().mockResolvedValue(0),
    findForModeration: vi.fn().mockResolvedValue(group),
    findDetail: vi.fn().mockResolvedValue(null),
    applyDecision: vi.fn<ReviewModerationRepository['applyDecision']>(async (command) => ({
      decision: {
        id: 'decision-1',
        moderatorName: 'Ana Moderadora',
        action: command.action,
        reason: command.reason,
        note: command.note,
        previousStatus:
          command.changes.find(({ reviewId }) => reviewId === command.targetId)?.previousStatus ??
          'PENDING',
        createdAt: command.decidedAt,
      },
      closedDisputeReviewIds: command.changes
        .filter(({ disputeOutcome }) => disputeOutcome !== null)
        .map(({ reviewId }) => reviewId),
    })),
    ...overrides,
  }
}
