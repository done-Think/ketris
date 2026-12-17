import { describe, expect, it, vi } from 'vitest'

import type { LateFeeSettingsRepository } from '../../../application/ports/late-fee-settings-repository.port'
import { GetLateFeeSettingsUseCase } from '../../../application/use-cases/get-late-fee-settings.use-case'
import { UpdateLateFeeSettingsUseCase } from '../../../application/use-cases/update-late-fee-settings.use-case'
import { owner } from '../../fixtures/charge'

const saved = {
  lateFeeRate: 2,
  monthlyInterestRate: 1,
  updatedAt: new Date('2026-12-14T12:00:00Z'),
}

function createSettingsRepository(
  overrides: Partial<LateFeeSettingsRepository> = {},
): LateFeeSettingsRepository {
  return {
    find: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockResolvedValue(saved),
    ...overrides,
  }
}

describe('GetLateFeeSettingsUseCase', () => {
  it('devolve 0 e 0 sem data enquanto a conta não definiu o padrão', async () => {
    const repository = createSettingsRepository()

    await expect(new GetLateFeeSettingsUseCase(repository).execute(owner)).resolves.toEqual({
      lateFeeRate: 0,
      monthlyInterestRate: 0,
      updatedAt: null,
    })
    expect(repository.find).toHaveBeenCalledWith('tenant-1')
  })

  it.each(['OWNER', 'AGENT'] as const)('deixa %s consultar o padrão salvo', async (actorRole) => {
    const repository = createSettingsRepository({ find: vi.fn().mockResolvedValue(saved) })

    await expect(
      new GetLateFeeSettingsUseCase(repository).execute({ ...owner, actorRole }),
    ).resolves.toEqual(saved)
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('recusa %s', async (actorRole) => {
    const repository = createSettingsRepository()

    await expect(
      new GetLateFeeSettingsUseCase(repository).execute({ ...owner, actorRole }),
    ).rejects.toMatchObject({ status: 403 })
    expect(repository.find).not.toHaveBeenCalled()
  })
})

describe('UpdateLateFeeSettingsUseCase', () => {
  it('grava os valores no tenant do ator, com o autor', async () => {
    const repository = createSettingsRepository()

    await expect(
      new UpdateLateFeeSettingsUseCase(repository).execute({
        ...owner,
        lateFeeRate: 2,
        monthlyInterestRate: 1,
      }),
    ).resolves.toEqual(saved)
    expect(repository.save).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      updatedById: 'owner-1',
      lateFeeRate: 2,
      monthlyInterestRate: 1,
    })
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)(
    'só a gestão altera: recusa %s',
    async (actorRole) => {
      const repository = createSettingsRepository()

      await expect(
        new UpdateLateFeeSettingsUseCase(repository).execute({
          ...owner,
          actorRole,
          lateFeeRate: 2,
          monthlyInterestRate: 1,
        }),
      ).rejects.toMatchObject({ status: 403 })
      expect(repository.save).not.toHaveBeenCalled()
    },
  )
})
