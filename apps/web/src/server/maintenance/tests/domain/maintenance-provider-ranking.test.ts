import { describe, expect, it } from 'vitest'

import {
  canReadProviderRatings,
  clampProviderPage,
  providerRating,
  rankProvidersByRating,
} from '../../domain/maintenance-provider-ranking'
import { actor, admin, agent, owner, renter } from '../fixtures/maintenance-ticket'

const rating = (average: number | null, reviewedTicketCount = 1) => ({
  average,
  reviewCount: reviewedTicketCount,
  reviewedTicketCount,
  lowRatingAlert: false,
})

describe('rankProvidersByRating', () => {
  const candidates = ['Ana', 'Beto', 'Caio', 'Duda', 'Eva'].map((name) => ({ id: name, name }))

  it('põe a maior média primeiro, desempata por mais chamados avaliados e depois pelo nome', () => {
    const ratings = new Map([
      ['Ana', rating(4.5, 1)],
      ['Beto', rating(4.8, 2)],
      ['Caio', rating(4.5, 3)],
      ['Duda', rating(4.5, 1)],
    ])

    expect(rankProvidersByRating(candidates, ratings)).toEqual([
      'Beto',
      'Caio',
      'Ana',
      'Duda',
      'Eva',
    ])
  })

  it('deixa quem ainda não tem nota no fim, por nome, mesmo com nota baixa nos outros', () => {
    const ratings = new Map([
      ['Caio', rating(1)],
      ['Ana', rating(null, 0)],
    ])

    expect(rankProvidersByRating(candidates, ratings)).toEqual([
      'Caio',
      'Ana',
      'Beto',
      'Duda',
      'Eva',
    ])
  })
})

describe('providerRating', () => {
  it('mostra quantas avaliações e quantos chamados avaliados', () => {
    expect(
      providerRating({
        subjectId: 'p',
        rating: { average: 3.5, count: 3 },
        sourceCount: 2,
        criteria: [],
        reviewAverages: [4.5, 2, 1.5],
      }),
    ).toEqual({ average: 3.5, reviewCount: 3, reviewedTicketCount: 2, lowRatingAlert: true })
  })

  it('trata prestador sem avaliação como sem nota', () => {
    expect(providerRating(undefined)).toEqual({
      average: null,
      reviewCount: 0,
      reviewedTicketCount: 0,
      lowRatingAlert: false,
    })
  })
})

describe('canReadProviderRatings', () => {
  it('mostra a nota só para a gestão e os corretores da imobiliária do catálogo', () => {
    expect(canReadProviderRatings(admin, 'tenant-1')).toBe(true)
    expect(canReadProviderRatings(agent, 'tenant-1')).toBe(true)
    expect(canReadProviderRatings(owner, 'tenant-1')).toBe(false)
    expect(canReadProviderRatings(renter, 'tenant-1')).toBe(false)
    expect(canReadProviderRatings(actor('OWNER', 'landlord', 'tenant-2'), 'tenant-1')).toBe(false)
  })
})

describe('clampProviderPage', () => {
  it('não deixa a página passar da última nem ficar abaixo da primeira', () => {
    expect(clampProviderPage(11, 9, 5)).toBe(3)
    expect(clampProviderPage(0, 2, 5)).toBe(1)
    expect(clampProviderPage(11, 2, 5)).toBe(2)
  })
})
