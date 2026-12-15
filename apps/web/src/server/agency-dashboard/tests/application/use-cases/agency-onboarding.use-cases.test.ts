import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { AgencyOnboardingRepository } from '../../../application/ports/agency-onboarding-repository.port'
import { DismissAgencyOnboardingUseCase } from '../../../application/use-cases/dismiss-agency-onboarding.use-case'
import { GetAgencyOnboardingUseCase } from '../../../application/use-cases/get-agency-onboarding.use-case'

const owner = { actorTenantId: 'tenant-1', actorId: 'user-1', actorRole: 'OWNER' as const }

function createRepository(
  overrides?: Partial<AgencyOnboardingRepository>,
): AgencyOnboardingRepository {
  return {
    findTenantAccountType: vi.fn().mockResolvedValue('AGENCY'),
    getProgress: vi.fn().mockResolvedValue({
      publishedProfile: true,
      teamMember: false,
      property: true,
      contract: false,
    }),
    isDismissed: vi.fn().mockResolvedValue(false),
    dismiss: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('GetAgencyOnboardingUseCase', () => {
  it('devolve os passos do tenant do ator e se a lista foi dispensada', async () => {
    const repository = createRepository({ isDismissed: vi.fn().mockResolvedValue(true) })

    const result = await new GetAgencyOnboardingUseCase(repository).execute(owner)

    expect(result).toEqual({
      steps: [
        { key: 'PUBLISH_PROFILE', completed: true },
        { key: 'INVITE_TEAM', completed: false },
        { key: 'ADD_PROPERTY', completed: true },
        { key: 'CREATE_CONTRACT', completed: false },
      ],
      dismissed: true,
    })
    expect(repository.findTenantAccountType).toHaveBeenCalledWith('tenant-1')
    expect(repository.getProgress).toHaveBeenCalledWith('tenant-1')
    expect(repository.isDismissed).toHaveBeenCalledWith('tenant-1')
  })

  it('recusa o corretor sem consultar o tenant nem o progresso', async () => {
    const repository = createRepository()

    await expect(
      new GetAgencyOnboardingUseCase(repository).execute({ ...owner, actorRole: 'AGENT' }),
    ).rejects.toThrow(ForbiddenError)
    expect(repository.findTenantAccountType).not.toHaveBeenCalled()
    expect(repository.getProgress).not.toHaveBeenCalled()
  })

  it('recusa o dono de uma conta de corretor autônomo', async () => {
    const repository = createRepository({
      findTenantAccountType: vi.fn().mockResolvedValue('BROKER'),
    })

    await expect(new GetAgencyOnboardingUseCase(repository).execute(owner)).rejects.toThrow(
      ForbiddenError,
    )
    expect(repository.getProgress).not.toHaveBeenCalled()
  })
})

describe('DismissAgencyOnboardingUseCase', () => {
  it('grava quem dispensou no tenant do ator e devolve a lista dispensada', async () => {
    const repository = createRepository()
    const before = Date.now()

    const result = await new DismissAgencyOnboardingUseCase(repository).execute(owner)

    expect(repository.dismiss).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      dismissedById: 'user-1',
      dismissedAt: expect.any(Date),
    })
    const [{ dismissedAt }] = vi.mocked(repository.dismiss).mock.calls[0]
    expect(dismissedAt.getTime()).toBeGreaterThanOrEqual(before)
    expect(result.dismissed).toBe(true)
    expect(result.steps).toHaveLength(4)
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)(
    'não deixa %s dispensar',
    async (actorRole) => {
      const repository = createRepository()

      await expect(
        new DismissAgencyOnboardingUseCase(repository).execute({ ...owner, actorRole }),
      ).rejects.toThrow(ForbiddenError)
      expect(repository.dismiss).not.toHaveBeenCalled()
    },
  )

  it('não deixa o dono de uma conta pessoal dispensar', async () => {
    const repository = createRepository({
      findTenantAccountType: vi.fn().mockResolvedValue('INDIVIDUAL'),
    })

    await expect(new DismissAgencyOnboardingUseCase(repository).execute(owner)).rejects.toThrow(
      ForbiddenError,
    )
    expect(repository.dismiss).not.toHaveBeenCalled()
  })
})
