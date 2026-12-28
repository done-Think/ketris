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
  it('marks the expired trial of the own account', async () => {
    const trialEndsAt = new Date('2026-12-18T12:00:00.000Z')
    const { useCase, trials } = createUseCase({
      status: 'TRIAL',
      trialEndsAt,
      accessUntil: null,
      billingExempt: false,
    })

    expect(await useCase.execute({ actorTenantId: 't1' })).toEqual({
      trialEndsAt,
      trialExpired: true,
      suspended: false,
      accessUntil: null,
    })
    expect(trials.findTrial).toHaveBeenCalledWith('t1')
  })

  it('does not mark a trial that is still running', async () => {
    const trialEndsAt = new Date('2026-12-19T12:00:00.000Z')
    const { useCase } = createUseCase({
      status: 'TRIAL',
      trialEndsAt,
      accessUntil: null,
      billingExempt: false,
    })

    expect(await useCase.execute({ actorTenantId: 't1' })).toEqual({
      trialEndsAt,
      trialExpired: false,
      suspended: false,
      accessUntil: null,
    })
  })

  it.each([
    [
      'conta ativa com data antiga de teste',
      {
        status: 'ACTIVE',
        trialEndsAt: new Date('2026-12-01'),
        accessUntil: null,
        billingExempt: false,
      },
    ],
    [
      'conta em teste sem data de fim',
      { status: 'TRIAL', trialEndsAt: null, accessUntil: null, billingExempt: false },
    ],
    [
      'conta isenta com o teste vencido',
      {
        status: 'TRIAL',
        trialEndsAt: new Date('2026-12-01'),
        accessUntil: null,
        billingExempt: true,
      },
    ],
    ['conta que não existe', null],
  ] as const)('does not block %s', async (_label, trial) => {
    const { useCase } = createUseCase(trial)

    expect((await useCase.execute({ actorTenantId: 't1' })).trialExpired).toBe(false)
  })

  it('marks an overdue account as suspended', async () => {
    const { useCase } = createUseCase({
      status: 'SUSPENDED',
      trialEndsAt: new Date('2026-11-01'),
      accessUntil: null,
      billingExempt: false,
    })

    expect(await useCase.execute({ actorTenantId: 't1' })).toMatchObject({
      suspended: true,
      trialExpired: false,
    })
  })

  it('returns suspended true and accessUntil for expired access', async () => {
    const accessUntil = new Date('2026-12-17T00:00:00.000Z')
    const { useCase } = createUseCase({
      status: 'ACTIVE',
      trialEndsAt: null,
      accessUntil,
      billingExempt: false,
    })

    expect(await useCase.execute({ actorTenantId: 't1' })).toMatchObject({
      suspended: true,
      accessUntil,
    })
  })

  it('does not mark an active account', async () => {
    const { useCase } = createUseCase({
      status: 'ACTIVE',
      trialEndsAt: null,
      accessUntil: new Date('2026-12-18T00:00:00.000Z'),
      billingExempt: false,
    })

    expect((await useCase.execute({ actorTenantId: 't1' })).suspended).toBe(false)
  })
})
