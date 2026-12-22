import { ForbiddenError } from '@server/shared/errors'
import { describe, expect, it, vi } from 'vitest'

import type { MaintenanceProviderRepository } from '../../../application/ports/maintenance-provider-repository.port'
import type { MaintenanceProviderReviews } from '../../../application/ports/maintenance-provider-reviews.port'
import { GetMaintenanceProviderReviewsUseCase } from '../../../application/use-cases/get-maintenance-provider-reviews.use-case'
import { ListMaintenanceProvidersUseCase } from '../../../application/use-cases/list-maintenance-providers.use-case'
import { MaintenanceProviderNotFoundError } from '../../../domain/errors'
import type { MaintenanceProviderRecord } from '../../../types/maintenance-provider'
import type { SubjectReviewSummary } from '../../../types/maintenance-review'
import { actor, admin, agent, owner, repository } from '../../fixtures/maintenance-ticket'

const at = new Date('2026-12-01T12:00:00.000Z')
const record = (id: string): MaintenanceProviderRecord => ({
  id,
  name: id,
  active: true,
  createdAt: at,
  updatedAt: at,
})
const summary = (subjectId: string, average: number, sourceCount = 1): SubjectReviewSummary => ({
  subjectId,
  rating: { average, count: sourceCount },
  sourceCount,
  criteria: [{ criterion: 'QUALITY', average, count: sourceCount }],
  reviewAverages: Array<number>(sourceCount).fill(average),
})

function providers(overrides: Partial<MaintenanceProviderRepository> = {}) {
  return {
    list: vi.fn().mockResolvedValue({
      items: [record('Ana'), record('Beto')],
      totalCount: 7,
      page: 1,
      pageSize: 2,
    }),
    listCandidates: vi
      .fn()
      .mockResolvedValue(['Ana', 'Beto', 'Caio'].map((id) => ({ id, name: id }))),
    findMany: vi.fn(async (_tenantId: string, ids: readonly string[]) =>
      [...ids].reverse().map(record),
    ),
    find: vi.fn().mockResolvedValue(record('Ana')),
    create: vi.fn(),
    update: vi.fn(),
    ...overrides,
  } satisfies MaintenanceProviderRepository
}

function reviews(summaries: SubjectReviewSummary[] = []): MaintenanceProviderReviews {
  return {
    summaries: vi.fn().mockResolvedValue(summaries),
    comments: vi
      .fn()
      .mockResolvedValue([
        { id: 'r1', comment: 'Rápido.', authorRole: 'RENTER', score: 5, createdAt: at },
      ]),
    averages: vi.fn().mockResolvedValue([]),
  }
}

const adminReviewer = { userId: 'admin', role: 'OWNER', tenantId: 'tenant-1' }

describe('ListMaintenanceProvidersUseCase com notas', () => {
  it('mostra a nota de cada prestador da página da gestão, mantendo a ordem por nome', async () => {
    const store = providers()
    const ratings = reviews([summary('Beto', 4.5, 2)])

    const page = await new ListMaintenanceProvidersUseCase(store, repository(), ratings).execute(
      admin,
    )

    expect(ratings.summaries).toHaveBeenCalledWith(adminReviewer, ['Ana', 'Beto'])
    expect(page).toMatchObject({ totalCount: 7, page: 1, pageSize: 2 })
    expect(page.items.map(({ id, rating }) => [id, rating])).toEqual([
      ['Ana', { average: null, reviewCount: 0, reviewedTicketCount: 0, lowRatingAlert: false }],
      ['Beto', { average: 4.5, reviewCount: 2, reviewedTicketCount: 2, lowRatingAlert: false }],
    ])
    expect(store.listCandidates).not.toHaveBeenCalled()
  })

  it('ordena pela nota a escolha do prestador de um chamado e pagina depois de ordenar', async () => {
    const store = providers()
    const ratings = reviews([summary('Caio', 4.9), summary('Ana', 3)])

    const page = await new ListMaintenanceProvidersUseCase(store, repository(), ratings).execute({
      ...admin,
      ticketId: 'ticket-1',
      search: 'a',
      page: 1,
      pageSize: 2,
    })

    expect(store.listCandidates).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({ search: 'a' }),
    )
    expect(store.findMany).toHaveBeenCalledWith('tenant-1', ['Caio', 'Ana'])
    expect(page).toMatchObject({ totalCount: 3, page: 1, pageSize: 2 })
    expect(page.items.map(({ id }) => id)).toEqual(['Caio', 'Ana'])

    const last = await new ListMaintenanceProvidersUseCase(store, repository(), ratings).execute({
      ...admin,
      ticketId: 'ticket-1',
      page: 9,
      pageSize: 2,
    })
    expect(last).toMatchObject({ page: 2, totalCount: 3 })
    expect(last.items.map(({ id, rating }) => [id, rating?.average])).toEqual([['Beto', null]])
  })

  it('ordena pela nota também para o corretor responsável que escolhe o prestador', async () => {
    const store = providers()
    const ratings = reviews([summary('Beto', 5)])

    const page = await new ListMaintenanceProvidersUseCase(
      store,
      repository({ responsibleId: 'agent' }),
      ratings,
    ).execute({ ...agent, ticketId: 'ticket-1' })

    expect(page.items[0]).toMatchObject({ id: 'Beto', rating: { average: 5 } })
  })

  it('mostra à gestão de outra imobiliária só as notas do próprio catálogo, no tenant dela', async () => {
    const store = providers()
    const ratings = reviews()
    const landlord = actor('OWNER', 'landlord', 'landlord-tenant')

    const page = await new ListMaintenanceProvidersUseCase(store, repository(), ratings).execute(
      landlord,
    )

    expect(page.items.every(({ rating }) => rating?.average === null)).toBe(true)
    expect(ratings.summaries).toHaveBeenCalledWith(
      { userId: 'landlord', role: 'OWNER', tenantId: 'landlord-tenant' },
      ['Ana', 'Beto'],
    )
  })

  it('devolve a lista sem nota quando não há fonte de notas', async () => {
    const store = providers()

    const page = await new ListMaintenanceProvidersUseCase(store, repository()).execute({
      ...admin,
      ticketId: 'ticket-1',
    })

    expect(page.items.map(({ rating }) => rating)).toEqual([null, null])
    expect(store.listCandidates).not.toHaveBeenCalled()
  })
})

describe('GetMaintenanceProviderReviewsUseCase', () => {
  it('mostra a nota, a nota por critério e os comentários do prestador do próprio tenant', async () => {
    const store = providers()
    const ratings = reviews([summary('Ana', 4, 2)])

    await expect(
      new GetMaintenanceProviderReviewsUseCase(store, ratings).execute({
        ...agent,
        providerId: 'Ana',
      }),
    ).resolves.toEqual({
      rating: { average: 4, reviewCount: 2, reviewedTicketCount: 2, lowRatingAlert: false },
      criteria: [{ criterion: 'QUALITY', average: 4, count: 2 }],
      comments: [{ id: 'r1', comment: 'Rápido.', authorRole: 'RENTER', score: 5, createdAt: at }],
    })
    expect(store.find).toHaveBeenCalledWith('tenant-1', 'Ana')
  })

  it('mostra sem nota o prestador ainda não avaliado', async () => {
    const ratings = reviews([])

    await expect(
      new GetMaintenanceProviderReviewsUseCase(providers(), ratings).execute({
        ...admin,
        providerId: 'Ana',
      }),
    ).resolves.toMatchObject({
      rating: { average: null, reviewCount: 0, reviewedTicketCount: 0, lowRatingAlert: false },
      criteria: [],
    })
  })

  it('responde 404 para prestador inexistente ou de outra imobiliária', async () => {
    const ratings = reviews()
    const store = providers({ find: vi.fn().mockResolvedValue(null) })

    await expect(
      new GetMaintenanceProviderReviewsUseCase(store, ratings).execute({
        ...admin,
        providerId: 'other',
      }),
    ).rejects.toBeInstanceOf(MaintenanceProviderNotFoundError)
    expect(ratings.summaries).not.toHaveBeenCalled()
  })

  it('recusa proprietário e inquilino antes de procurar o prestador', async () => {
    for (const reader of [owner, actor('RENTER')]) {
      const store = providers()
      await expect(
        new GetMaintenanceProviderReviewsUseCase(store, reviews()).execute({
          ...reader,
          providerId: 'Ana',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError)
      expect(store.find).not.toHaveBeenCalled()
    }
  })
})
