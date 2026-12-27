import { describe, expect, it } from 'vitest'

import {
  sourceColumns,
  subjectColumns,
  subjectFilter,
  toReviewRecord,
} from '../../infrastructure/review-mapper'
import type { ReviewRow } from '../../types/review-persistence'

const row: ReviewRow = {
  id: 'review-1',
  tenantId: 'tenant-1',
  authorUserId: null,
  authorRole: 'RENTER',
  subjectType: 'BROKER',
  subjectBrokerId: 'broker-1',
  subjectProviderId: null,
  sourceType: 'VISIT',
  sourceVisitId: 'visit-1',
  sourceContractId: null,
  sourceMaintenanceTicketId: null,
  invitationId: null,
  reviewerType: 'VISITOR',
  contractPeriod: null,
  status: 'PUBLISHED',
  comment: null,
  moderationStatus: 'PENDING',
  commentVisibility: 'PUBLIC',
  contentFlags: ['PHONE'],
  moderatedAt: null,
  receivedNoticeAt: null,
  createdAt: new Date('2026-12-01T12:00:00.000Z'),
  updatedAt: new Date('2026-12-01T12:00:00.000Z'),
  updatedById: null,
  deletedAt: null,
  deletedById: null,
  scores: [{ criterion: 'SERVICE', score: 4 }],
  dispute: null,
}

describe('review mapper', () => {
  it('preenche só a coluna do tipo de avaliado e de origem', () => {
    expect(subjectColumns({ type: 'BROKER', id: 'broker-1' }, 'tenant-1')).toEqual({
      subjectType: 'BROKER',
      subjectBrokerId: 'broker-1',
      subjectProviderId: null,
    })
    expect(subjectColumns({ type: 'AGENCY', id: 'tenant-1' }, 'tenant-1')).toEqual({
      subjectType: 'AGENCY',
      subjectBrokerId: null,
      subjectProviderId: null,
    })
    expect(sourceColumns({ type: 'CONTRACT', id: 'contract-1' })).toEqual({
      sourceType: 'CONTRACT',
      sourceVisitId: null,
      sourceContractId: 'contract-1',
      sourceMaintenanceTicketId: null,
    })
    expect(subjectFilter('BROKER', ['broker-1'])).toEqual({
      subjectType: 'BROKER',
      subjectBrokerId: { in: ['broker-1'] },
    })
  })

  it('não grava avaliação de imobiliária em outro tenant', () => {
    expect(() => subjectColumns({ type: 'AGENCY', id: 'tenant-2' }, 'tenant-1')).toThrow()
  })

  it('lê o avaliado e a origem pelas colunas do tipo, e a imobiliária pelo tenant', () => {
    expect(toReviewRecord(row)).toMatchObject({
      subject: { type: 'BROKER', id: 'broker-1' },
      source: { type: 'VISIT', id: 'visit-1' },
      authorUserId: null,
      moderationStatus: 'PENDING',
      commentVisibility: 'PUBLIC',
      contentFlags: ['PHONE'],
      moderatedAt: null,
      receivedNoticeAt: null,
      openDispute: false,
    })
    expect(
      toReviewRecord({
        ...row,
        subjectType: 'AGENCY',
        subjectBrokerId: null,
        sourceType: 'CONTRACT',
        sourceVisitId: null,
        sourceContractId: 'contract-1',
      }),
    ).toMatchObject({
      subject: { type: 'AGENCY', id: 'tenant-1' },
      source: { type: 'CONTRACT', id: 'contract-1' },
    })
  })

  it('locks the review while its dispute waits for a decision', () => {
    expect(toReviewRecord({ ...row, dispute: { decidedAt: null } }).openDispute).toBe(true)
    expect(
      toReviewRecord({ ...row, dispute: { decidedAt: new Date('2026-12-02T12:00:00.000Z') } })
        .openDispute,
    ).toBe(false)
  })

  it('falha alto quando a linha não tem a coluna do tipo', () => {
    expect(() => toReviewRecord({ ...row, subjectBrokerId: null })).toThrow(
      'Review row without subjectBrokerId.',
    )
  })
})
