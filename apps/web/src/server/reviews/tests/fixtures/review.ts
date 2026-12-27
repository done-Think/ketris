import { vi } from 'vitest'

import type { ReviewAttemptLimiter } from '../../application/ports/review-attempt-limiter.port'
import type { ReviewModerationNotifier } from '../../application/ports/review-moderation-notifier.port'
import type { ReviewRepository } from '../../application/ports/review-repository.port'
import type { ReviewSourceGateway } from '../../application/ports/review-source-gateway.port'
import type { ReviewActor, ReviewParticipation, ReviewRecord } from '../../types/review-application'

export const completedAt = new Date('2026-12-01T13:00:00.000Z')
export const now = new Date('2026-12-10T15:00:00.000Z')

export const agencyOwner: ReviewActor = { userId: 'owner-1', role: 'OWNER', tenantId: 'tenant-1' }
export const renter: ReviewActor = {
  userId: 'renter-1',
  role: 'RENTER',
  tenantId: 'system-renters',
}

export function participation(overrides: Partial<ReviewParticipation> = {}): ReviewParticipation {
  return {
    tenantId: 'tenant-1',
    subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
    criteria: ['QUALITY', 'DEADLINE', 'PRICE'],
    completedAt,
    ...overrides,
  }
}

export function storedReview(overrides: Partial<ReviewRecord> = {}): ReviewRecord {
  return {
    id: 'review-1',
    tenantId: 'tenant-1',
    authorUserId: 'owner-1',
    authorRole: 'OWNER',
    subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
    source: { type: 'MAINTENANCE_TICKET', id: 'ticket-1' },
    status: 'PUBLISHED',
    comment: null,
    scores: [
      { criterion: 'QUALITY', score: 5 },
      { criterion: 'DEADLINE', score: 4 },
      { criterion: 'PRICE', score: 3 },
    ],
    moderationStatus: 'APPROVED',
    commentVisibility: 'TENANT_ONLY',
    contentFlags: [],
    moderatedAt: null,
    receivedNoticeAt: null,
    openDispute: false,
    createdAt: new Date('2026-12-08T12:00:00.000Z'),
    updatedAt: new Date('2026-12-08T12:00:00.000Z'),
    ...overrides,
  }
}

export function createReviewRepository(
  overrides: Partial<ReviewRepository> = {},
): ReviewRepository {
  return {
    create: vi.fn(async ({ moderation, ...review }) =>
      storedReview({ ...review, ...moderation, id: 'review-new', status: 'PUBLISHED' }),
    ),
    findAuthored: vi.fn().mockResolvedValue(storedReview()),
    findAuthoredBySource: vi.fn().mockResolvedValue(null),
    update: vi.fn(async (changes) =>
      storedReview({ scores: changes.scores, comment: changes.comment, ...changes.moderation }),
    ),
    listPublishedScores: vi.fn().mockResolvedValue([]),
    listPublicSubjectScores: vi.fn().mockResolvedValue([]),
    listPublishedReviews: vi.fn().mockResolvedValue([]),
    listRecentComments: vi.fn().mockResolvedValue([]),
    listPublicSubjectReviews: vi.fn().mockResolvedValue([]),
    ...overrides,
  }
}

export function createTicketSource(
  result: ReviewParticipation | null = participation(),
): ReviewSourceGateway {
  return { type: 'MAINTENANCE_TICKET', findParticipation: vi.fn().mockResolvedValue(result) }
}

export function createLimiter(allowed = true): ReviewAttemptLimiter {
  return { consume: vi.fn().mockResolvedValue(allowed) }
}

export function createModerationNotifier(): ReviewModerationNotifier {
  return {
    reviewReceived: vi.fn().mockResolvedValue(undefined),
    disputeDecided: vi.fn().mockResolvedValue(undefined),
    reviewModerated: vi.fn().mockResolvedValue(undefined),
  }
}
