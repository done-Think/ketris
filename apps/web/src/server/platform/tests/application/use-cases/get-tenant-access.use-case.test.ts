import { describe, expect, it, vi } from 'vitest'

import type { TenantTrialRepository } from '../../../application/ports/tenant-trial-repository.port'
import { GetTenantAccessUseCase } from '../../../application/use-cases/get-tenant-access.use-case'
import type { TenantTrial } from '../../../types/tenant-trial'

const now = new Date('2026-12-18T12:00:00.000Z')

function createUseCase(trial: TenantTrial | null) {
  const trials: TenantTrialRepository = { findTrial: vi.fn().mockResolvedValue(trial) }

  return { useCase: new GetTenantAccessUseCase(trials, () => now), trials }
}

describe('GetTenantAccessUseCase', () => {
  it('marca o teste vencido da própria conta', async () => {
    const trialEndsAt = new Date('2026-12-18T12:00:00.000Z')
    const { useCase, trials } = createUseCase({
      status: 'TRIAL',
      trialEndsAt,
      billingExempt: false,
    })

    expect(await useCase.execute({ actorTenantId: 't1' })).toEqual({
      trialEndsAt,
      trialExpired: true,
    })
    expect(trials.findTrial).toHaveBeenCalledWith('t1')
  })

  it('não marca o teste que ainda corre', async () => {
    const trialEndsAt = new Date('2026-12-19T12:00:00.000Z')
    const { useCase } = createUseCase({ status: 'TRIAL', trialEndsAt, billingExempt: false })

    expect(await useCase.execute({ actorTenantId: 't1' })).toEqual({
      trialEndsAt,
      trialExpired: false,
    })
  })

  it.each([
    [
      'conta ativa com data antiga de teste',
      { status: 'ACTIVE', trialEndsAt: new Date('2026-12-01'), billingExempt: false },
    ],
    [
      'conta em teste sem data de fim',
      { status: 'TRIAL', trialEndsAt: null, billingExempt: false },
    ],
    [
      'conta isenta com o teste vencido',
      { status: 'TRIAL', trialEndsAt: new Date('2026-12-01'), billingExempt: true },
    ],
    ['conta que não existe', null],
  ] as const)('não bloqueia %s', async (_label, trial) => {
    const { useCase } = createUseCase(trial)

    expect((await useCase.execute({ actorTenantId: 't1' })).trialExpired).toBe(false)
  })
})
