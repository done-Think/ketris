import { describe, expect, it, vi } from 'vitest'

import { RENTER_TENANT_SLUG } from '@shared/contracts/platform/system-tenants'

import type { PlatformPlanRepository } from '../../../application/ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../../../application/ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { createSubscriptions as createTenantSubscriptions } from '../../fixtures/tenant-subscription'
import { RunPlatformBillingUseCase } from '../../../application/use-cases/run-platform-billing.use-case'
import type { PlatformPlan } from '../../../types/platform-plan'
import type { TrialTenant } from '../../../types/platform-invoice'
import type { PlatformTenant } from '../../../types/platform-tenant'
import type { TenantAccountType, TenantStatus } from '../../../types/tenant-account'
import type { TenantStatusChange } from '../../../types/tenant-status-history'

const now = new Date('2026-12-05T12:00:00.000Z')
const createdAt = new Date('2026-11-01T00:00:00.000Z')

function tenant(
  id: string,
  status: TenantStatus,
  accountType: TenantAccountType = 'AGENCY',
  slug = id,
): PlatformTenant {
  return {
    id,
    name: `Conta ${id}`,
    slug,
    accountType,
    status,
    canceledAt: null,
    billingExempt: false,
    createdAt,
  }
}

function trial(id: string, slug = id): TrialTenant {
  return { ...tenant(id, 'TRIAL', 'AGENCY', slug), trialEndsAt: new Date('2026-12-04T00:00:00Z') }
}

const agencyPlan: PlatformPlan = {
  accountType: 'AGENCY',
  monthlyPrice: 199.99,
  includedUnits: 10,
  extraUnitPrice: 19.99,
  createdAt,
  updatedAt: createdAt,
  updatedBy: null,
}

function createUseCase({
  tenants = [] as PlatformTenant[],
  trials = [] as TrialTenant[],
  billed = [] as string[],
  statusChanges = [] as TenantStatusChange[],
  overdue = [] as string[],
  subscribed = [] as string[],
  autoSuspension = false,
  updateResult = (id: string): PlatformTenant | null => tenant(id, 'ACTIVE'),
} = {}) {
  const tenantRepository: PlatformTenantRepository = {
    findMany: vi.fn().mockResolvedValue(tenants),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn(),
    updateAccount: vi.fn().mockImplementation(async (id: string) => updateResult(id)),
    findStatusChanges: vi.fn().mockResolvedValue(statusChanges),
    countUsage: vi.fn().mockResolvedValue(new Map([['a1', { properties: 0, brokers: 12 }]])),
  }
  const plans: PlatformPlanRepository = {
    findAll: vi.fn().mockResolvedValue([agencyPlan]),
    update: vi.fn(),
  }
  const subscriptions: PlatformSubscriptionRepository = {
    findTrialsEndingBetween: vi.fn().mockResolvedValue(trials),
    findBilledTenantIds: vi.fn().mockResolvedValue(new Set(billed)),
    createInvoices: vi.fn().mockImplementation(async (invoices: unknown[]) => invoices.length),
    findTenantIdsWithOpenInvoicesDueBefore: vi.fn().mockResolvedValue(new Set(overdue)),
    suspendForNonpayment: vi.fn().mockImplementation(async (id: string) => updateResult(id)),
    findInvoice: vi.fn(),
    markInvoicePaid: vi.fn(),
    summarizeOpenInvoicesDueBefore: vi.fn(),
    findInvoicesByTenant: vi.fn(),
  }
  const tenantSubscriptions = createTenantSubscriptions({
    findSubscribedTenantIds: vi.fn().mockResolvedValue(new Set(subscribed)),
  })
  const useCase = new RunPlatformBillingUseCase(
    tenantRepository,
    plans,
    subscriptions,
    tenantSubscriptions,
    () => autoSuspension,
    () => now,
  )

  return { useCase, tenantRepository, subscriptions }
}

describe('RunPlatformBillingUseCase', () => {
  it('keeps the expired trial in TRIAL: only the payment activates the account', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      tenants: [tenant('t1', 'TRIAL')],
      trials: [trial('t1')],
    })

    expect(await useCase.execute()).toEqual({ invoicesCreated: 0, suspended: 0 })
    expect(subscriptions.findTrialsEndingBetween).not.toHaveBeenCalled()
    expect(tenantRepository.updateAccount).not.toHaveBeenCalled()
    expect(subscriptions.createInvoices).not.toHaveBeenCalled()
  })

  it('issues the monthly invoice only for active billable accounts without an invoice yet', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      tenants: [
        tenant('a1', 'ACTIVE'),
        tenant('a2', 'ACTIVE'),
        tenant('t1', 'TRIAL'),
        tenant('s1', 'SUSPENDED'),
        tenant('c1', 'CANCELED'),
        tenant('renters', 'ACTIVE', 'AGENCY', RENTER_TENANT_SLUG),
      ],
      billed: ['a2'],
    })

    const result = await useCase.execute()

    expect(result.invoicesCreated).toBe(1)
    expect(subscriptions.findBilledTenantIds).toHaveBeenCalledWith(
      new Date('2026-12-01T00:00:00.000Z'),
    )
    expect(tenantRepository.countUsage).toHaveBeenCalledWith(['a1'])
    expect(subscriptions.createInvoices).toHaveBeenCalledWith([
      expect.objectContaining({
        tenantId: 'a1',
        referenceMonth: new Date('2026-12-01T00:00:00.000Z'),
        dueDate: new Date('2026-12-10T00:00:00.000Z'),
        usage: 12,
        extraUnits: 2,
        total: 239.97,
      }),
    ])
  })

  it('does not invoice or suspend the billing-exempt account, even when active with an overdue invoice', async () => {
    const { useCase, subscriptions } = createUseCase({
      tenants: [{ ...tenant('a1', 'ACTIVE'), billingExempt: true }],
      overdue: ['a1'],
      autoSuspension: true,
    })

    expect(await useCase.execute()).toEqual({ invoicesCreated: 0, suspended: 0 })
    expect(subscriptions.suspendForNonpayment).not.toHaveBeenCalled()
  })

  it('does not invoice or suspend an account that pays by the Asaas subscription', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      tenants: [tenant('a1', 'ACTIVE'), tenant('sub', 'ACTIVE')],
      overdue: ['sub'],
      subscribed: ['sub'],
      autoSuspension: true,
    })

    expect(await useCase.execute()).toEqual({ invoicesCreated: 1, suspended: 0 })
    expect(tenantRepository.countUsage).toHaveBeenCalledWith(['a1'])
    expect(subscriptions.createInvoices).toHaveBeenCalledWith([
      expect.objectContaining({ tenantId: 'a1' }),
    ])
    expect(subscriptions.suspendForNonpayment).not.toHaveBeenCalled()
  })

  it('writes nothing when every account already has the monthly invoice', async () => {
    const { useCase, subscriptions } = createUseCase({
      tenants: [tenant('a1', 'ACTIVE')],
      billed: ['a1'],
    })

    expect(await useCase.execute()).toEqual({ invoicesCreated: 0, suspended: 0 })
    expect(subscriptions.createInvoices).not.toHaveBeenCalled()
  })

  it('does not invoice an account that became active this month, created active or reactivated', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      tenants: [
        tenant('a1', 'ACTIVE'),
        { ...tenant('new', 'ACTIVE'), createdAt: new Date('2026-12-03T12:00:00.000Z') },
        tenant('back', 'ACTIVE'),
      ],
      statusChanges: [
        {
          tenantId: 'a1',
          fromStatus: 'TRIAL',
          toStatus: 'ACTIVE',
          changedAt: new Date('2026-10-20T12:00:00.000Z'),
        },
        {
          tenantId: 'back',
          fromStatus: 'SUSPENDED',
          toStatus: 'ACTIVE',
          changedAt: new Date('2026-12-01T03:00:00.000Z'),
        },
      ],
    })

    expect((await useCase.execute()).invoicesCreated).toBe(1)
    expect(tenantRepository.findStatusChanges).toHaveBeenCalledWith(
      new Date('2026-12-01T03:00:00.000Z'),
    )
    expect(subscriptions.createInvoices).toHaveBeenCalledWith([
      expect.objectContaining({ tenantId: 'a1' }),
    ])
  })

  it('suspends nobody when automatic suspension is off', async () => {
    const { useCase, subscriptions } = createUseCase({
      tenants: [tenant('a1', 'ACTIVE')],
      billed: ['a1'],
      overdue: ['a1'],
    })

    expect((await useCase.execute()).suspended).toBe(0)
    expect(subscriptions.findTenantIdsWithOpenInvoicesDueBefore).not.toHaveBeenCalled()
    expect(subscriptions.suspendForNonpayment).not.toHaveBeenCalled()
  })

  it('suspends for nonpayment only the active account with an invoice overdue beyond the grace period', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      tenants: [
        tenant('a1', 'ACTIVE'),
        tenant('a2', 'ACTIVE'),
        tenant('s1', 'SUSPENDED'),
        tenant('renters', 'ACTIVE', 'AGENCY', RENTER_TENANT_SLUG),
      ],
      billed: ['a1', 'a2', 's1', 'renters'],
      overdue: ['a1', 's1', 'renters'],
      autoSuspension: true,
    })

    expect((await useCase.execute()).suspended).toBe(1)
    expect(subscriptions.findTenantIdsWithOpenInvoicesDueBefore).toHaveBeenCalledWith(
      new Date('2026-12-02T00:00:00.000Z'),
    )
    expect(subscriptions.suspendForNonpayment).toHaveBeenCalledTimes(1)
    expect(subscriptions.suspendForNonpayment).toHaveBeenCalledWith(
      'a1',
      new Date('2026-12-02T00:00:00.000Z'),
      {
        fromStatus: 'ACTIVE',
        toStatus: 'SUSPENDED',
        changedAt: now,
        changedById: null,
        reason: 'NONPAYMENT',
      },
    )
    expect(tenantRepository.updateAccount).not.toHaveBeenCalled()
  })
})
