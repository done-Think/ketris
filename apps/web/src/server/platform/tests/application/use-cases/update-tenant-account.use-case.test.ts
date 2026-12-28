import { describe, expect, it, vi } from 'vitest'

import type { PlatformTenant } from '../../../types/platform-tenant'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { UpdateTenantAccountUseCase } from '../../../application/use-cases/update-tenant-account.use-case'

const now = new Date('2026-10-15T12:00:00.000Z')

const activeTenant: PlatformTenant = {
  id: 'tenant-1',
  name: 'Imobiliária A',
  slug: 'imobiliaria-a',
  accountType: 'AGENCY',
  status: 'ACTIVE',
  canceledAt: null,
  accessUntil: null,
  billingExempt: false,
  createdAt: new Date('2026-01-10T00:00:00.000Z'),
}

function createRepository(tenant: PlatformTenant | null): PlatformTenantRepository {
  return {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(tenant),
    updateAccount: vi
      .fn()
      .mockImplementation(async (_id, _expected, account) => ({ ...tenant, ...account })),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn(),
  }
}

describe('UpdateTenantAccountUseCase', () => {
  it('throws TenantNotFoundError when the tenant does not exist', async () => {
    const repository = createRepository(null)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await expect(
      useCase.execute({
        tenantId: 'missing',
        accountType: 'BROKER',
        status: 'ACTIVE',
        actorId: 'admin-1',
      }),
    ).rejects.toMatchObject({ code: 'TENANT_NOT_FOUND' })
    expect(repository.updateAccount).not.toHaveBeenCalled()
  })

  it.each(['SUSPENDED', 'BLOCKED'] as const)(
    'refuses to set an exempt account to %s',
    async (status) => {
      for (const [tenant, billingExempt] of [
        [activeTenant, true],
        [{ ...activeTenant, billingExempt: true }, undefined],
      ] as const) {
        const repository = createRepository(tenant)
        const useCase = new UpdateTenantAccountUseCase(repository, () => now)

        await expect(
          useCase.execute({
            tenantId: 'tenant-1',
            accountType: 'AGENCY',
            status,
            billingExempt,
            actorId: 'admin-1',
          }),
        ).rejects.toMatchObject({ status: 409, code: 'TENANT_BILLING_EXEMPT_STATUS_CONFLICT' })
        expect(repository.updateAccount).not.toHaveBeenCalled()
      }
    },
  )

  it('suspends an exempt account when the same change removes the exemption', async () => {
    const repository = createRepository({ ...activeTenant, billingExempt: true })
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'SUSPENDED',
      billingExempt: false,
      actorId: 'admin-1',
    })

    expect(repository.updateAccount).toHaveBeenCalled()
  })

  it('changes only the account type without recording a status change', async () => {
    const repository = createRepository(activeTenant)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'BROKER',
      status: 'ACTIVE',
      actorId: 'admin-1',
    })

    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: false },
      { accountType: 'BROKER', status: 'ACTIVE', canceledAt: null, billingExempt: false },
      null,
      null,
    )
  })

  it('on cancel, records the date and the status change with who made it', async () => {
    const repository = createRepository(activeTenant)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    const result = await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'CANCELED',
      actorId: 'admin-1',
    })

    expect(result.canceledAt).toEqual(now)
    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: false },
      { accountType: 'AGENCY', status: 'CANCELED', canceledAt: now, billingExempt: false },
      { fromStatus: 'ACTIVE', toStatus: 'CANCELED', changedAt: now, changedById: 'admin-1' },
      null,
    )
  })

  it('keeps the original date and records no change when editing an already cancelled tenant', async () => {
    const canceledAt = new Date('2026-09-03T10:00:00.000Z')
    const repository = createRepository({ ...activeTenant, status: 'CANCELED', canceledAt })
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    const result = await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'INDIVIDUAL',
      status: 'CANCELED',
      actorId: 'admin-1',
    })

    expect(result.canceledAt).toEqual(canceledAt)
    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'CANCELED', billingExempt: false },
      { accountType: 'INDIVIDUAL', status: 'CANCELED', canceledAt, billingExempt: false },
      null,
      null,
    )
  })

  it('on reactivation, clears the shown date but records the reactivation in the history', async () => {
    const repository = createRepository({
      ...activeTenant,
      status: 'CANCELED',
      canceledAt: new Date('2026-09-03T10:00:00.000Z'),
    })
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    const result = await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'ACTIVE',
      actorId: 'admin-2',
    })

    expect(result.canceledAt).toBeNull()
    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'CANCELED', billingExempt: false },
      { accountType: 'AGENCY', status: 'ACTIVE', canceledAt: null, billingExempt: false },
      { fromStatus: 'CANCELED', toStatus: 'ACTIVE', changedAt: now, changedById: 'admin-2' },
      null,
    )
  })

  it('records changes that are not cancellations, such as suspending', async () => {
    const repository = createRepository(activeTenant)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'SUSPENDED',
      actorId: null,
    })

    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: false },
      { accountType: 'AGENCY', status: 'SUSPENDED', canceledAt: null, billingExempt: false },
      { fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', changedAt: now, changedById: null },
      null,
    )
  })

  it('starting a trial gives it a new end 7 days ahead', async () => {
    const repository = createRepository(activeTenant)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'TRIAL',
      actorId: 'admin-1',
    })

    expect(vi.mocked(repository.updateAccount).mock.calls[0][2]).toEqual({
      accountType: 'AGENCY',
      status: 'TRIAL',
      canceledAt: null,
      trialEndsAt: new Date('2026-10-22T12:00:00.000Z'),
      billingExempt: false,
    })
  })

  it('keeps the trial end when an account already in trial is edited', async () => {
    const repository = createRepository({ ...activeTenant, status: 'TRIAL' })
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'BROKER',
      status: 'TRIAL',
      actorId: 'admin-1',
    })

    expect(vi.mocked(repository.updateAccount).mock.calls[0][2].trialEndsAt).toBeUndefined()
  })

  it('marks the account as billing exempt and records who did it and when', async () => {
    const repository = createRepository(activeTenant)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'AGENCY',
      status: 'ACTIVE',
      billingExempt: true,
      actorId: 'admin-1',
    })

    expect(repository.updateAccount).toHaveBeenCalledWith(
      'tenant-1',
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: false },
      { accountType: 'AGENCY', status: 'ACTIVE', canceledAt: null, billingExempt: true },
      null,
      { changedAt: now, changedById: 'admin-1' },
    )
  })

  it('keeps the exemption and records no change when the request leaves it out', async () => {
    const repository = createRepository({ ...activeTenant, billingExempt: true })
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await useCase.execute({
      tenantId: 'tenant-1',
      accountType: 'BROKER',
      status: 'ACTIVE',
      actorId: 'admin-1',
    })

    const [, , account, , billingExemptChange] = vi.mocked(repository.updateAccount).mock.calls[0]
    expect(account.billingExempt).toBe(true)
    expect(billingExemptChange).toBeNull()
  })

  it('throws a conflict when another change altered the status before saving', async () => {
    const repository = createRepository(activeTenant)
    vi.mocked(repository.updateAccount).mockResolvedValue(null)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await expect(
      useCase.execute({
        tenantId: 'tenant-1',
        accountType: 'AGENCY',
        status: 'CANCELED',
        actorId: 'admin-1',
      }),
    ).rejects.toMatchObject({ code: 'TENANT_ACCOUNT_CHANGED_CONCURRENTLY', status: 409 })
  })

  it('throws TenantNotFoundError when the tenant was deleted before saving', async () => {
    const repository = createRepository(activeTenant)
    vi.mocked(repository.findById).mockResolvedValueOnce(activeTenant).mockResolvedValueOnce(null)
    vi.mocked(repository.updateAccount).mockResolvedValue(null)
    const useCase = new UpdateTenantAccountUseCase(repository, () => now)

    await expect(
      useCase.execute({
        tenantId: 'tenant-1',
        accountType: 'BROKER',
        status: 'ACTIVE',
        actorId: 'admin-1',
      }),
    ).rejects.toMatchObject({ code: 'TENANT_NOT_FOUND', status: 404 })
  })
})
