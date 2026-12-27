import { describe, expect, it } from 'vitest'

import {
  canReviewAsAccount,
  contractReviewerType,
  contractReviewNoticesDue,
  contractReviewParticipation,
} from '../../domain/contract-review-policy'
import type { ContractReviewCandidate } from '../../types/contract-review'
import { contractFixture, contractParty } from '../fixtures/contract'

const now = new Date('2031-07-05T12:00:00.000Z')
const activeContract = contractFixture({
  status: 'ACTIVE',
  startDate: new Date('2031-01-01'),
  parties: [
    contractParty({ id: 'landlord', role: 'LANDLORD', userId: 'owner-user' }),
    contractParty({ id: 'renter', role: 'RENTER', userId: 'renter-user' }),
    contractParty({ id: 'staff', role: 'LANDLORD', userId: 'staff-user' }),
  ],
})

describe('canReviewAsAccount', () => {
  it('libera o inquilino, o proprietário da imobiliária e o locador com conta própria', () => {
    expect(canReviewAsAccount('RENTER', 'system', 'agency')).toBe(true)
    expect(canReviewAsAccount('PROPERTY_OWNER', 'agency', 'agency')).toBe(true)
    expect(canReviewAsAccount('OWNER', 'landlord-account', 'agency')).toBe(true)
  })

  it('bloqueia a equipe da própria imobiliária e o proprietário de outra imobiliária', () => {
    expect(canReviewAsAccount('OWNER', 'agency', 'agency')).toBe(false)
    expect(canReviewAsAccount('AGENT', 'agency', 'agency')).toBe(false)
    expect(canReviewAsAccount('PROPERTY_OWNER', 'other', 'agency')).toBe(false)
  })
})

const renter = { userId: 'renter-user', role: 'RENTER' as const, tenantId: 'system' }
const landlordAccount = { userId: 'owner-user', role: 'OWNER' as const, tenantId: 'landlord' }

describe('contractReviewerType', () => {
  it('usa o papel da parte vinculada, preferindo locatário', () => {
    expect(contractReviewerType(activeContract, renter)).toBe('RENTER')
    expect(contractReviewerType(activeContract, landlordAccount)).toBe('LANDLORD')
    expect(contractReviewerType(activeContract, { ...renter, userId: 'nobody' })).toBeNull()
    expect(
      contractReviewerType(
        contractFixture({
          parties: [
            contractParty({ id: 'a', role: 'LANDLORD', userId: 'both' }),
            contractParty({ id: 'b', role: 'RENTER', userId: 'both' }),
          ],
        }),
        { ...renter, userId: 'both' },
      ),
    ).toBe('RENTER')
  })

  it('trata o proprietário do imóvel na imobiliária como locador, mesmo sem vínculo', () => {
    expect(
      contractReviewerType(activeContract, {
        userId: 'property-owner',
        role: 'PROPERTY_OWNER',
        tenantId: 'agency',
      }),
    ).toBe('LANDLORD')
  })

  it('não dá tipo para a equipe da imobiliária, mesmo vinculada como parte', () => {
    expect(
      contractReviewerType(activeContract, {
        userId: 'staff-user',
        role: 'OWNER',
        tenantId: 'agency',
      }),
    ).toBeNull()
  })
})

describe('contractReviewParticipation', () => {
  it('avalia a imobiliária do contrato no semestre aberto, com a nota geral obrigatória', () => {
    expect(
      contractReviewParticipation(
        activeContract,
        { userId: 'renter-user', role: 'RENTER', tenantId: 'system' },
        now,
      ),
    ).toEqual({
      tenantId: 'agency',
      subject: { type: 'AGENCY', id: 'agency' },
      criteria: ['OVERALL'],
      optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
      completedAt: new Date('2031-07-01T03:00:00.000Z'),
      reviewerType: 'RENTER',
      period: { key: 'S1', moment: 'PERIODIC', opensAt: new Date('2031-07-01T03:00:00.000Z') },
    })
  })

  it('não deixa a equipe vinculada como parte avaliar a própria imobiliária', () => {
    const participation = contractReviewParticipation(
      activeContract,
      { userId: 'staff-user', role: 'OWNER', tenantId: 'agency' },
      now,
    )

    expect(participation).toMatchObject({ criteria: [], completedAt: null, period: null })
  })

  it('não abre para quem não é parte do contrato', () => {
    expect(
      contractReviewParticipation(
        activeContract,
        { userId: 'other', role: 'RENTER', tenantId: 'system' },
        now,
      ),
    ).toMatchObject({ criteria: [], period: null })
  })
})

describe('contractReviewNoticesDue', () => {
  const candidate = (
    overrides: Partial<ContractReviewCandidate> = {},
  ): ContractReviewCandidate => ({
    contractId: 'contract',
    tenantId: 'agency',
    status: 'ACTIVE',
    startDate: new Date('2031-01-01'),
    closedAt: null,
    reviewers: [
      { userId: 'renter-user', partyRole: 'RENTER', userRole: 'RENTER', userTenantId: 'system' },
      {
        userId: 'owner-user',
        partyRole: 'LANDLORD',
        userRole: 'OWNER',
        userTenantId: 'landlord',
      },
      {
        userId: 'property-owner',
        partyRole: 'LANDLORD',
        userRole: 'PROPERTY_OWNER',
        userTenantId: 'agency',
      },
      { userId: 'staff-user', partyRole: 'LANDLORD', userRole: 'OWNER', userTenantId: 'agency' },
      { userId: 'guarantor', partyRole: 'GUARANTOR', userRole: 'RENTER', userTenantId: 'system' },
    ],
    ...overrides,
  })

  it('avisa uma vez cada inquilino e proprietário com o período aberto', () => {
    expect(contractReviewNoticesDue([candidate()], now)).toEqual([
      {
        tenantId: 'agency',
        contractId: 'contract',
        userId: 'renter-user',
        userTenantId: 'system',
        period: 'S1',
        moment: 'PERIODIC',
      },
      {
        tenantId: 'agency',
        contractId: 'contract',
        userId: 'owner-user',
        userTenantId: 'landlord',
        period: 'S1',
        moment: 'PERIODIC',
      },
      {
        tenantId: 'agency',
        contractId: 'contract',
        userId: 'property-owner',
        userTenantId: 'agency',
        period: 'S1',
        moment: 'PERIODIC',
      },
    ])
  })

  it('não avisa fora da janela de 30 dias nem antes dos 6 meses', () => {
    expect(contractReviewNoticesDue([candidate()], new Date('2031-08-01T12:00:00.000Z'))).toEqual(
      [],
    )
    expect(contractReviewNoticesDue([candidate()], new Date('2031-06-30T12:00:00.000Z'))).toEqual(
      [],
    )
  })

  it('avisa o encerramento com o período final', () => {
    const closed = candidate({ status: 'CLOSED', closedAt: new Date('2031-03-10T15:00:00.000Z') })

    expect(contractReviewNoticesDue([closed], new Date('2031-03-11T12:00:00.000Z'))).toEqual([
      expect.objectContaining({ userId: 'renter-user', period: 'END', moment: 'CLOSING' }),
      expect.objectContaining({ userId: 'owner-user', period: 'END', moment: 'CLOSING' }),
      expect.objectContaining({ userId: 'property-owner', period: 'END', moment: 'CLOSING' }),
    ])
  })
})
