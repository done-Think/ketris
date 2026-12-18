import { describe, expect, it, vi } from 'vitest'

import { TenantSlugAlreadyInUseError } from '../../../domain/errors'
import type { TenantSummary } from '../../../types/tenant-summary'
import type { TenantRepository } from '../../../application/ports/tenant-repository.port'
import { CreateTenantUseCase } from '../../../application/use-cases/create-tenant.use-case'

const createdTenant: TenantSummary = {
  id: 't1',
  name: 'Imobiliária Nova',
  slug: 'imobiliaria-nova',
  createdAt: new Date(),
}

function createRepository(findBySlug?: TenantRepository['findBySlug']): TenantRepository {
  return {
    findBySlug: findBySlug ?? vi.fn().mockResolvedValue(null),
    findById: vi.fn(),
    create: vi.fn().mockResolvedValue(createdTenant),
    searchByName: vi.fn(),
  }
}

describe('CreateTenantUseCase', () => {
  it('creates a tenant when the slug does not exist yet', async () => {
    const repository = createRepository()
    const useCase = new CreateTenantUseCase(repository)

    const result = await useCase.execute({ name: 'Imobiliária Nova', slug: 'imobiliaria-nova' })

    expect(result).toEqual(createdTenant)
    expect(repository.create).toHaveBeenCalledWith({
      name: 'Imobiliária Nova',
      slug: 'imobiliaria-nova',
    })
  })

  it('passes on the chosen account type and initial status, ending the trial in 7 days', async () => {
    const repository = createRepository()
    const now = new Date('2026-12-18T15:00:00.000Z')
    const useCase = new CreateTenantUseCase(repository, () => now)

    await useCase.execute({
      name: 'Corretor Novo',
      slug: 'corretor-novo',
      accountType: 'BROKER',
      status: 'TRIAL',
    })

    expect(repository.create).toHaveBeenCalledWith({
      name: 'Corretor Novo',
      slug: 'corretor-novo',
      accountType: 'BROKER',
      status: 'TRIAL',
      trialEndsAt: new Date('2026-12-25T15:00:00.000Z'),
    })
  })

  it('leaves the trial end empty for an account created active', async () => {
    const repository = createRepository()
    const useCase = new CreateTenantUseCase(repository)

    await useCase.execute({ name: 'Ativa', slug: 'ativa', status: 'ACTIVE' })

    expect(vi.mocked(repository.create).mock.calls[0][0].trialEndsAt).toBeUndefined()
  })

  it('throws TenantSlugAlreadyInUseError when the slug already exists', async () => {
    const repository = createRepository(vi.fn().mockResolvedValue(createdTenant))
    const useCase = new CreateTenantUseCase(repository)

    await expect(useCase.execute({ name: 'Outra', slug: 'imobiliaria-nova' })).rejects.toThrow(
      TenantSlugAlreadyInUseError,
    )
    expect(repository.create).not.toHaveBeenCalled()
  })
})
