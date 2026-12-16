import { describe, expect, it, vi } from 'vitest'
import { ListContractOpportunitiesUseCase } from '../../../application/use-cases/list-contract-opportunities.use-case'

describe('Contracts opportunity catalog', () => {
  it('applies the manager tenant and forwards the search and pagination', async () => {
    const page = { items: [], totalCount: 0, page: 2, pageSize: 25 }
    const list = vi.fn().mockResolvedValue(page)
    expect(
      await new ListContractOpportunitiesUseCase({ list }).execute({
        actorTenantId: 'agency',
        actorId: 'manager',
        actorRole: 'OWNER',
        search: 'Apartamento',
        page: 2,
        pageSize: 25,
      }),
    ).toBe(page)
    expect(list).toHaveBeenCalledWith({
      tenantId: 'agency',
      search: 'Apartamento',
      page: 2,
      pageSize: 25,
    })
  })

  it('restricts the broker opportunities to the properties they are responsible for', async () => {
    const list = vi.fn()
    await new ListContractOpportunitiesUseCase({ list }).execute({
      actorTenantId: 'agency',
      actorId: 'agent',
      actorRole: 'AGENT',
      page: 1,
      pageSize: 25,
    })
    expect(list).toHaveBeenCalledWith({
      tenantId: 'agency',
      responsibleId: 'agent',
      page: 1,
      pageSize: 25,
    })
  })

  it.each(['PROPERTY_OWNER', 'RENTER'] as const)(
    'refuses the %s profile before querying data',
    (role) => {
      const list = vi.fn()
      expect(() =>
        new ListContractOpportunitiesUseCase({ list }).execute({
          actorTenantId: 'agency',
          actorId: 'reader',
          actorRole: role,
          page: 1,
          pageSize: 25,
        }),
      ).toThrow()
      expect(list).not.toHaveBeenCalled()
    },
  )
})
