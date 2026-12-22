import { describe, expect, it } from 'vitest'

import {
  providerReviewCompletedAt,
  providerReviewCriteria,
  providerReviewParticipation,
  reviewActorOf,
} from '../../domain/maintenance-review-policy'
import type { MaintenanceTicket } from '../../types/maintenance-ticket'
import { actor, admin, agent, owner, renter, ticket } from '../fixtures/maintenance-ticket'

const resolvedAt = new Date('2026-12-01T13:00:00.000Z')
const completed: MaintenanceTicket = {
  ...ticket,
  status: 'RESOLVED',
  resolvedAt,
  provider: { id: 'provider-1', name: 'Hidro Fácil' },
}

describe('providerReviewCriteria', () => {
  it('pede qualidade, prazo e preço à gestão da imobiliária do chamado', () => {
    expect(providerReviewCriteria(admin, completed)).toEqual(['QUALITY', 'DEADLINE', 'PRICE'])
  })

  it('pede atendimento e resolução ao inquilino do imóvel do chamado', () => {
    expect(providerReviewCriteria(renter, completed)).toEqual(['SERVICE', 'RESOLUTION'])
  })

  it.each([
    ['corretor', agent],
    ['proprietário', owner],
    ['inquilino de outro imóvel', actor('RENTER', 'other-renter')],
    ['gestão de outra imobiliária', actor('OWNER', 'other-admin', 'tenant-2')],
  ])('não pede nota ao %s', (_role, reviewer) => {
    expect(providerReviewCriteria(reviewer, completed)).toEqual([])
  })

  it('não pede nota à gestão de outra imobiliária que é locadora do imóvel', () => {
    const landlord = actor('OWNER', 'landlord', 'tenant-2')
    const withLandlord = {
      ...completed,
      access: { ...completed.access, landlordIds: ['landlord'] },
    }

    expect(providerReviewCriteria(landlord, withLandlord)).toEqual([])
  })

  it('não pede nota ao inquilino quando o contrato do chamado não vale mais', () => {
    const invalid = { ...completed, access: { ...completed.access, validContract: false } }

    expect(providerReviewCriteria(renter, invalid)).toEqual([])
  })
})

describe('providerReviewCompletedAt', () => {
  it('usa a data de conclusão do chamado resolvido', () => {
    expect(providerReviewCompletedAt(completed)).toEqual(resolvedAt)
  })

  it.each([
    'OPEN',
    'IN_PROGRESS',
    'AWAITING_CONFIRMATION',
    'DISPUTED',
    'CANCELED',
    'CLOSED',
  ] as const)('não conta como concluído no status %s', (status) => {
    expect(providerReviewCompletedAt({ ...completed, status })).toBeNull()
  })

  it('não conta como concluído o chamado reaberto, que perde a data de conclusão', () => {
    expect(providerReviewCompletedAt({ ...completed, status: 'OPEN', resolvedAt: null })).toBeNull()
  })

  it('não conta como concluído o chamado arquivado', () => {
    expect(providerReviewCompletedAt({ ...completed, deletedAt: new Date() })).toBeNull()
  })
})

describe('providerReviewParticipation', () => {
  it('avalia o prestador cadastrado no chamado, no tenant do chamado', () => {
    expect(providerReviewParticipation(renter, completed)).toEqual({
      tenantId: 'tenant-1',
      subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
      criteria: ['SERVICE', 'RESOLUTION'],
      completedAt: resolvedAt,
    })
  })

  it.each([
    ['sem prestador', null],
    ['com prestador só digitado, sem cadastro', { name: 'Vizinho' }],
  ])('não tem avaliado no chamado %s', (_case, provider) => {
    expect(providerReviewParticipation(admin, { ...completed, provider }).subject).toBeNull()
  })
})

describe('reviewActorOf', () => {
  it('leva quem pede para o módulo de avaliações com o papel e o tenant dele', () => {
    expect(reviewActorOf(renter)).toEqual({
      userId: 'renter',
      role: 'RENTER',
      tenantId: 'tenant-1',
    })
  })
})
