import { describe, expect, it } from 'vitest'

import {
  ReviewDisputeExistsError,
  ReviewLockedByModerationError,
  ReviewNotFoundError,
  ReviewReplyEditWindowClosedError,
  ReviewReplyExistsError,
  ReviewReplyNotAllowedError,
  ReviewReplyNotFoundError,
} from '../../domain/errors'
import {
  assertCanCreateReply,
  assertCanDispute,
  assertCanEditReply,
  canDisputeAs,
  canReplyAs,
  filterReviewReply,
  receivedReviewPermissions,
  receivedReviewsScope,
  replyEditDeadline,
} from '../../domain/review-response-policy'
import { ForbiddenError } from '@server/shared/errors'
import {
  broker,
  brokerReview,
  landlord,
  lastReplyEditMoment,
  otherBroker,
  otherTenantOwner,
  owner,
  receivedReview,
  replyEditClosedAt,
  storedDispute,
  storedReply,
  tenantRenter,
} from '../fixtures/review-moderation'

describe('who answers a received review', () => {
  it('the agency review is answered and disputed only by the OWNER', () => {
    const review = receivedReview()

    expect(canReplyAs(owner, review)).toBe(true)
    expect(canDisputeAs(owner, review)).toBe(true)
    for (const actor of [broker, tenantRenter, landlord]) {
      expect(canReplyAs(actor, review)).toBe(false)
      expect(canDisputeAs(actor, review)).toBe(false)
    }
  })

  it('the broker review is answered by the broker; the OWNER only when the broker is inactive', () => {
    expect(canReplyAs(broker, brokerReview())).toBe(true)
    expect(canReplyAs(otherBroker, brokerReview())).toBe(false)
    expect(canReplyAs(owner, brokerReview())).toBe(false)
    expect(canReplyAs(owner, brokerReview({ subjectActive: false }))).toBe(true)
  })

  it('the broker review is disputed by the broker or by the OWNER', () => {
    expect(canDisputeAs(broker, brokerReview())).toBe(true)
    expect(canDisputeAs(owner, brokerReview())).toBe(true)
    expect(canDisputeAs(otherBroker, brokerReview())).toBe(false)
    expect(canDisputeAs(tenantRenter, brokerReview())).toBe(false)
  })

  it('a maintenance review is never answered nor disputed', () => {
    const maintenance = receivedReview({
      subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
    })

    expect(canReplyAs(owner, maintenance)).toBe(false)
    expect(canDisputeAs(owner, maintenance)).toBe(false)
    expect(() => assertCanDispute(owner, maintenance)).toThrow(ReviewNotFoundError)
  })
})

describe('reply rules', () => {
  it('another tenant, a held or a removed review answer the same 404', () => {
    expect(() => assertCanCreateReply(otherTenantOwner, receivedReview())).toThrow(
      ReviewNotFoundError,
    )
    expect(() => assertCanCreateReply(owner, null)).toThrow(ReviewNotFoundError)
    expect(() =>
      assertCanCreateReply(owner, receivedReview({ moderationStatus: 'PENDING' })),
    ).toThrow(ReviewNotFoundError)
    expect(() =>
      assertCanCreateReply(owner, receivedReview({ moderationStatus: 'REMOVED' })),
    ).toThrow(ReviewNotFoundError)
  })

  it('the wrong person in the same tenant gets 403', () => {
    expect(() => assertCanCreateReply(broker, receivedReview())).toThrow(ForbiddenError)
  })

  it('only a public comment can be answered', () => {
    expect(() =>
      assertCanCreateReply(owner, receivedReview({ commentVisibility: 'TENANT_ONLY' })),
    ).toThrow(ReviewReplyNotAllowedError)
    expect(() =>
      assertCanCreateReply(owner, receivedReview({ moderationStatus: 'COMMENT_HIDDEN' })),
    ).toThrow(ReviewReplyNotAllowedError)
    expect(() => assertCanCreateReply(owner, receivedReview({ comment: null }))).toThrow(
      ReviewReplyNotAllowedError,
    )
  })

  it('accepts one reply per review', () => {
    expect(() => assertCanCreateReply(owner, receivedReview())).not.toThrow()
    expect(() => assertCanCreateReply(owner, receivedReview({ reply: storedReply() }))).toThrow(
      ReviewReplyExistsError,
    )
  })

  it('edits the reply until the end of the 7th day in São Paulo', () => {
    const review = receivedReview({ reply: storedReply() })

    expect(replyEditDeadline(storedReply())).toEqual(replyEditClosedAt)
    expect(() => assertCanEditReply(owner, review, lastReplyEditMoment)).not.toThrow()
    expect(() => assertCanEditReply(owner, review, replyEditClosedAt)).toThrow(
      ReviewReplyEditWindowClosedError,
    )
  })

  it('only the author edits the reply: the OWNER never edits the broker reply and vice versa', () => {
    const brokerReply = brokerReview({
      subjectActive: false,
      reply: storedReply({ authorUserId: 'broker-1' }),
    })
    const ownerReply = brokerReview({ reply: storedReply({ authorUserId: 'owner-1' }) })

    expect(() => assertCanEditReply(owner, brokerReply, lastReplyEditMoment)).toThrow(
      ForbiddenError,
    )
    expect(() => assertCanEditReply(broker, ownerReply, lastReplyEditMoment)).toThrow(
      ForbiddenError,
    )
    expect(() =>
      assertCanEditReply(
        broker,
        brokerReview({ reply: storedReply({ authorUserId: 'broker-1' }) }),
        lastReplyEditMoment,
      ),
    ).not.toThrow()
    expect(receivedReviewPermissions(owner, brokerReply, lastReplyEditMoment)).toMatchObject({
      editReply: false,
    })
    expect(receivedReviewPermissions(broker, ownerReply, lastReplyEditMoment)).toMatchObject({
      editReply: false,
    })
  })

  it('refuses to edit a missing or a removed reply', () => {
    expect(() => assertCanEditReply(owner, receivedReview(), lastReplyEditMoment)).toThrow(
      ReviewReplyNotFoundError,
    )
    expect(() =>
      assertCanEditReply(
        owner,
        receivedReview({ reply: storedReply({ moderationStatus: 'REMOVED' }) }),
        lastReplyEditMoment,
      ),
    ).toThrow(ReviewLockedByModerationError)
  })

  it('holds a reply with a phone or a curse word', () => {
    expect(filterReviewReply('Obrigado!')).toEqual({
      contentFlags: [],
      moderationStatus: 'APPROVED',
    })
    expect(filterReviewReply('Ligue 11 98888-7777')).toEqual({
      contentFlags: ['PHONE'],
      moderationStatus: 'PENDING',
    })
  })
})

describe('dispute rules', () => {
  it('accepts one dispute per review, also when only the comment was hidden', () => {
    expect(() => assertCanDispute(owner, receivedReview())).not.toThrow()
    expect(() =>
      assertCanDispute(owner, receivedReview({ moderationStatus: 'COMMENT_HIDDEN' })),
    ).not.toThrow()
    expect(() => assertCanDispute(owner, receivedReview({ dispute: storedDispute() }))).toThrow(
      ReviewDisputeExistsError,
    )
  })

  it('refuses another tenant with 404 and a broker on the agency review with 403', () => {
    expect(() => assertCanDispute(otherTenantOwner, receivedReview())).toThrow(ReviewNotFoundError)
    expect(() => assertCanDispute(broker, receivedReview())).toThrow(ForbiddenError)
  })
})

describe('received reviews', () => {
  it('the agency list is for the OWNER with agency and broker reviews; the broker list is the actor own reviews', () => {
    expect(receivedReviewsScope(owner, 'agency')).toEqual({
      tenantId: 'tenant-1',
      subjectTypes: ['AGENCY', 'BROKER'],
      subjectBrokerId: null,
    })
    expect(receivedReviewsScope(broker, 'broker')).toEqual({
      tenantId: 'tenant-1',
      subjectTypes: ['BROKER'],
      subjectBrokerId: 'broker-1',
    })
    expect(() => receivedReviewsScope(broker, 'agency')).toThrow(ForbiddenError)
    expect(() => receivedReviewsScope(tenantRenter, 'broker')).toThrow(ForbiddenError)
    expect(() => receivedReviewsScope(landlord, 'broker')).toThrow(ForbiddenError)
  })

  it('tells the screen what each person can do on each review', () => {
    expect(receivedReviewPermissions(owner, receivedReview(), lastReplyEditMoment)).toEqual({
      reply: true,
      editReply: false,
      dispute: true,
    })
    expect(
      receivedReviewPermissions(
        owner,
        receivedReview({ reply: storedReply(), dispute: storedDispute() }),
        lastReplyEditMoment,
      ),
    ).toEqual({ reply: false, editReply: true, dispute: false })
    expect(
      receivedReviewPermissions(owner, receivedReview({ reply: storedReply() }), replyEditClosedAt),
    ).toEqual({ reply: false, editReply: false, dispute: true })
    expect(receivedReviewPermissions(owner, brokerReview(), lastReplyEditMoment)).toEqual({
      reply: false,
      editReply: false,
      dispute: true,
    })
    expect(
      receivedReviewPermissions(owner, brokerReview({ subjectActive: false }), lastReplyEditMoment),
    ).toEqual({ reply: true, editReply: false, dispute: true })
  })
})
