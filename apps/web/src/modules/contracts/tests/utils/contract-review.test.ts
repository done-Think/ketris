import { describe, expect, it } from 'vitest'

import {
  buildContractReviewPayload,
  canReviewContracts,
  contractReviewCardState,
  contractReviewDaysLeft,
  contractReviewDefaultValues,
  contractReviewEditState,
  isContractReviewEditable,
} from '../../utils/contract-review'
import type { ContractReview, ContractReviewStatus } from '../../types/contract-review'

const status: ContractReviewStatus = {
  criteria: ['OVERALL'],
  optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
  reviewableUntil: '2027-01-01T03:00:00.000Z',
  canReview: true,
  period: { key: 'S1', moment: 'PERIODIC' },
  reviewerType: 'RENTER',
  review: null,
}

describe('contract review utils', () => {
  it('only the renter, the property owner and the landlord with their own account rate', () => {
    expect(canReviewContracts('RENTER')).toBe(true)
    expect(canReviewContracts('PROPERTY_OWNER')).toBe(true)
    expect(canReviewContracts('INDIVIDUAL_OWNER')).toBe(true)
    expect(canReviewContracts('AGENCY_MANAGER')).toBe(false)
    expect(canReviewContracts('AGENT')).toBe(false)
    expect(canReviewContracts(null)).toBe(false)
  })

  it('shows the closed card only for the final rating', () => {
    expect(contractReviewCardState(status)).toBe('open')
    expect(contractReviewCardState({ ...status, canReview: false })).toBeNull()
    expect(
      contractReviewCardState({
        ...status,
        canReview: false,
        period: { key: 'END', moment: 'CLOSING' },
      }),
    ).toBe('closed')
  })

  it('counts the days left in the São Paulo calendar', () => {
    expect(
      contractReviewDaysLeft(status.reviewableUntil!, new Date('2026-12-22T12:00:00.000Z')),
    ).toBe(9)
    expect(
      contractReviewDaysLeft(status.reviewableUntil!, new Date('2027-01-01T02:59:00.000Z')),
    ).toBe(0)
  })

  it('starts every criterion empty, or with the stars of the invite in the overall rating', () => {
    expect(contractReviewDefaultValues(status, 3).scores).toEqual({
      OVERALL: 3,
      SERVICE: null,
      MAINTENANCE_SPEED: null,
      BILLING_CLARITY: null,
    })
  })

  it('sends only the criteria with a rating', () => {
    expect(
      buildContractReviewPayload(['OVERALL', 'SERVICE', 'BILLING_CLARITY'], {
        scores: { OVERALL: 5, SERVICE: null, BILLING_CLARITY: 2 },
        comment: '   ',
      }),
    ).toEqual({
      scores: [
        { criterion: 'OVERALL', score: 5 },
        { criterion: 'BILLING_CLARITY', score: 2 },
      ],
      comment: null,
    })
  })
})

describe('contract review edit state', () => {
  const review: ContractReview = {
    id: 'review-1',
    subject: { type: 'AGENCY', id: 'agency' },
    source: { type: 'CONTRACT', id: 'contract-1' },
    status: 'PUBLISHED',
    score: 4,
    scores: [{ criterion: 'OVERALL', score: 4 }],
    comment: null,
    commentPublic: true,
    moderationStatus: 'APPROVED',
    canEdit: true,
    createdAt: '2026-12-20T15:00:00.000Z',
    updatedAt: '2026-12-20T15:00:00.000Z',
    editableUntil: '2026-12-28T03:00:00.000Z',
  }
  const now = new Date('2026-12-22T12:00:00.000Z')

  it('follows the server permission inside the deadline', () => {
    expect(contractReviewEditState(review, now)).toBe('editable')
    expect(isContractReviewEditable(review, now)).toBe(true)
    expect(contractReviewEditState({ ...review, canEdit: false }, now)).toBe('underReview')
    expect(isContractReviewEditable({ ...review, canEdit: false }, now)).toBe(false)
  })

  it('calls the review expired once the deadline passes', () => {
    expect(contractReviewEditState(review, new Date('2026-12-28T03:00:00.000Z'))).toBe('expired')
  })
})
