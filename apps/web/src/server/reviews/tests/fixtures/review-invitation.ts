import { vi } from 'vitest'

import type { ReviewInvitationNotifier } from '../../application/ports/review-invitation-notifier.port'
import type { ReviewInvitationRepository } from '../../application/ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../../application/ports/review-invitation-tokens.port'
import type { ReviewRecord } from '../../types/review-application'
import type {
  ReviewInvitationRecord,
  VisitReviewInvitationRequest,
} from '../../types/review-invitation'
import { storedReview } from './review'

export const visitAt = new Date('2026-12-10T13:00:00.000Z')
export const issuedAt = new Date('2026-12-10T18:00:00.000Z')
export const invitationToken = 'a'.repeat(43)

export function invitationRequest(
  overrides: Partial<VisitReviewInvitationRequest> = {},
): VisitReviewInvitationRequest {
  return {
    tenantId: 'tenant-1',
    visitId: 'visit-1',
    brokerId: 'broker-1',
    recipientName: '  Lia Souza  ',
    email: ' Lia@Mail.com ',
    phone: '(11) 98888-7777',
    propertyLabel: 'Apto 12 - Rua das Flores',
    visitAt,
    actorUserId: 'agent-1',
    ...overrides,
  }
}

export function storedInvitation(
  overrides: Partial<ReviewInvitationRecord> = {},
): ReviewInvitationRecord {
  return {
    id: 'invitation-1',
    tenantId: 'tenant-1',
    visitId: 'visit-1',
    brokerId: 'broker-1',
    brokerName: 'Rafael Lima',
    agencyName: 'Morada Prime',
    recipientUserId: null,
    recipientName: 'Lia Souza',
    email: 'lia@mail.com',
    phone: '(11) 98888-7777',
    propertyLabel: 'Apto 12 - Rua das Flores',
    visitAt,
    expiresAt: new Date('2027-01-10T03:00:00.000Z'),
    canceledAt: null,
    createdAt: issuedAt,
    reviews: [],
    ...overrides,
  }
}

export function invitationReview(
  subjectType: 'BROKER' | 'AGENCY',
  overrides: Partial<ReviewRecord> = {},
): ReviewRecord {
  return storedReview({
    id: `review-${subjectType.toLowerCase()}`,
    authorUserId: null,
    authorRole: 'RENTER',
    subject: { type: subjectType, id: subjectType === 'BROKER' ? 'broker-1' : 'tenant-1' },
    source: { type: 'VISIT', id: 'visit-1' },
    comment: 'Atendimento atencioso.',
    commentVisibility: 'PUBLIC',
    scores: [{ criterion: 'SERVICE', score: subjectType === 'BROKER' ? 5 : 4 }],
    receivedNoticeAt: new Date('2026-12-11T12:00:00.000Z'),
    createdAt: new Date('2026-12-11T12:00:00.000Z'),
    updatedAt: new Date('2026-12-11T12:00:00.000Z'),
    ...overrides,
  })
}

export function reviewedInvitation(
  overrides: Partial<ReviewInvitationRecord> = {},
): ReviewInvitationRecord {
  return storedInvitation({
    reviews: [invitationReview('BROKER'), invitationReview('AGENCY')],
    ...overrides,
  })
}

export function createInvitationRepository(
  overrides: Partial<ReviewInvitationRepository> = {},
): ReviewInvitationRepository {
  return {
    findByVisit: vi.fn().mockResolvedValue(null),
    findByTokenHash: vi.fn().mockResolvedValue(storedInvitation()),
    findAccountByEmail: vi.fn().mockResolvedValue(null),
    hasRecentForContact: vi.fn().mockResolvedValue(false),
    create: vi.fn(async (invitation) =>
      storedInvitation({ ...invitation, createdAt: issuedAt, canceledAt: null, reviews: [] }),
    ),
    cancel: vi.fn().mockResolvedValue(true),
    restore: vi.fn().mockResolvedValue(true),
    createReviews: vi.fn<ReviewInvitationRepository['createReviews']>(
      async ({ reviews, comment, moderation }) =>
        reviews.map(({ subjectType, scores }) =>
          invitationReview(subjectType, { scores, comment, ...moderation, createdAt: issuedAt }),
        ),
    ),
    updateReviews: vi.fn<ReviewInvitationRepository['updateReviews']>(
      async ({ reviews, comment }) =>
        reviews.map(({ id, scores, moderation }) =>
          invitationReview(id === 'review-broker' ? 'BROKER' : 'AGENCY', {
            scores,
            comment,
            ...moderation,
          }),
        ),
    ),
    ...overrides,
  }
}

export function createInvitationTokens(): ReviewInvitationTokens {
  return {
    issue: vi.fn((id: string) => ({ token: `token-${id}`, tokenHash: `hash-${id}` })),
    hash: vi.fn((token: string) => `hash:${token}`),
  }
}

export function createInvitationNotifier(): ReviewInvitationNotifier {
  return { invited: vi.fn().mockResolvedValue(undefined) }
}
