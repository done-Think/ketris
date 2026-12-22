import { describe, expect, it, vi } from 'vitest'

import { RENTER_TENANT_SLUG } from '@shared/contracts/platform/system-tenants'

import type { PlatformPlanRepository } from '../../../application/ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../../../application/ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { RunPlatformBillingUseCase } from '../../../application/use-cases/run-platform-billing.use-case'
import type { PlatformPlan } from '../../../types/platform-plan'
import type { NewPlatformInvoice, TrialTenant } from '../../../types/platform-invoice'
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
  return { id, name: `Conta ${id}`, slug, accountType, status, canceledAt: null, createdAt }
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
    findTrialsEndingBy: vi.fn().mockResolvedValue(trials),
    findBilledTenantIds: vi.fn().mockResolvedValue(new Set(billed)),
    createInvoices: vi.fn().mockImplementation(async (invoices: unknown[]) => invoices.length),
    findTenantIdsWithOpenInvoicesDueBefore: vi.fn().mockResolvedValue(new Set(overdue)),
    suspendForNonpayment: vi.fn().mockImplementation(async (id: string) => updateResult(id)),
    findInvoice: vi.fn(),
    markInvoicePaid: vi.fn(),
    summarizeOpenInvoicesDueBefore: vi.fn(),
    findInvoicesByTenant: vi.fn(),
  }
  const useCase = new RunPlatformBillingUseCase(
    tenantRepository,
    plans,
    subscriptions,
    () => autoSuspension,
    () => now,
  )

  return { useCase, tenantRepository, subscriptions }
}

describe('RunPlatformBillingUseCase', () => {
  it('encerra o teste vencido como mudança do sistema, fora o tenant de locatários', async () => {
    const { useCase, tenantRepository, subscriptions } = createUseCase({
      trials: [trial('t1'), trial('renters', RENTER_TENANT_SLUG)],
    })

    const result = await useCase.execute()

    expect(result.trialsEnded).toBe(1)
    expect(subscriptions.findTrialsEndingBy).toHaveBeenCalledWith(now)
    expect(tenantRepository.updateAccount).toHaveBeenCalledTimes(1)
    expect(tenantRepository.updateAccount).toHaveBeenCalledWith(
      't1',
      { accountType: 'AGENCY', status: 'TRIAL' },
      { accountType: 'AGENCY', status: 'ACTIVE', canceledAt: null },
      {
        fromStatus: 'TRIAL',
        toStatus: 'ACTIVE',
        changedAt: now,
        changedById: null,
        reason: 'TRIAL_ENDED',
      },
    )
  })

  it('não conta o teste que outra pessoa mudou no meio do caminho', async () => {
    const { useCase } = createUseCase({ trials: [trial('t1')], updateResult: () => null })

    expect((await useCase.execute()).trialsEnded).toBe(0)
  })

  it('gera a fatura do mês só para contas ativas cobráveis ainda sem fatura', async () => {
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

  it('não grava nada quando todas as contas já têm a fatura do mês', async () => {
    const { useCase, subscriptions } = createUseCase({
      tenants: [tenant('a1', 'ACTIVE')],
      billed: ['a1'],
    })

    expect(await useCase.execute()).toEqual({ trialsEnded: 0, invoicesCreated: 0, suspended: 0 })
    expect(subscriptions.createInvoices).not.toHaveBeenCalled()
  })

  it('não fatura a conta que ficou ativa neste mês, criada ativa ou reativada', async () => {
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

  it('não fatura o mês em que o teste acabou e emite a primeira fatura no mês seguinte, com um vencimento só', async () => {
    let status: TenantStatus = 'TRIAL'
    let today = new Date('2026-12-20T12:00:00.000Z')
    const changes: TenantStatusChange[] = []
    const invoices: NewPlatformInvoice[] = []
    const tenantRepository: PlatformTenantRepository = {
      findMany: vi.fn(async () => [tenant('a1', status)]),
      findPage: vi.fn(),
      countByStatus: vi.fn(),
      findById: vi.fn(),
      updateAccount: vi.fn(async (id, _expected, account, change) => {
        status = account.status
        if (change) changes.push({ tenantId: id, ...change })
        return tenant(id, status)
      }),
      findStatusChanges: vi.fn(async () => changes),
      countUsage: vi.fn().mockResolvedValue(new Map([['a1', { properties: 0, brokers: 3 }]])),
    }
    const subscriptions: PlatformSubscriptionRepository = {
      findTrialsEndingBy: vi.fn(async () =>
        status === 'TRIAL'
          ? [{ ...tenant('a1', 'TRIAL'), trialEndsAt: new Date('2026-12-20T03:00:00.000Z') }]
          : [],
      ),
      findBilledTenantIds: vi.fn(
        async (referenceMonth: Date) =>
          new Set(
            invoices
              .filter((invoice) => invoice.referenceMonth.getTime() === referenceMonth.getTime())
              .map((invoice) => invoice.tenantId),
          ),
      ),
      createInvoices: vi.fn(async (drafts: NewPlatformInvoice[]) => {
        invoices.push(...drafts)
        return drafts.length
      }),
      findTenantIdsWithOpenInvoicesDueBefore: vi.fn(),
      suspendForNonpayment: vi.fn(),
      findInvoice: vi.fn(),
      markInvoicePaid: vi.fn(),
      summarizeOpenInvoicesDueBefore: vi.fn(),
      findInvoicesByTenant: vi.fn(),
    }
    const plans: PlatformPlanRepository = {
      findAll: vi.fn().mockResolvedValue([agencyPlan]),
      update: vi.fn(),
    }
    const useCase = new RunPlatformBillingUseCase(
      tenantRepository,
      plans,
      subscriptions,
      () => false,
      () => today,
    )

    expect(await useCase.execute()).toEqual({ trialsEnded: 1, invoicesCreated: 0, suspended: 0 })
    today = new Date('2027-01-01T12:00:00.000Z')
    expect(await useCase.execute()).toEqual({ trialsEnded: 0, invoicesCreated: 1, suspended: 0 })

    expect(invoices).toEqual([
      expect.objectContaining({
        tenantId: 'a1',
        referenceMonth: new Date('2027-01-01T00:00:00.000Z'),
        dueDate: new Date('2027-01-10T00:00:00.000Z'),
        total: 199.99,
      }),
    ])
  })

  it('não suspende ninguém com a suspensão automática desligada', async () => {
    const { useCase, subscriptions } = createUseCase({
      tenants: [tenant('a1', 'ACTIVE')],
      billed: ['a1'],
      overdue: ['a1'],
    })

    expect((await useCase.execute()).suspended).toBe(0)
    expect(subscriptions.findTenantIdsWithOpenInvoicesDueBefore).not.toHaveBeenCalled()
    expect(subscriptions.suspendForNonpayment).not.toHaveBeenCalled()
  })

  it('suspende por falta de pagamento só a conta ativa com fatura vencida além da tolerância', async () => {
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
      new Date('2026-11-25T00:00:00.000Z'),
    )
    expect(subscriptions.suspendForNonpayment).toHaveBeenCalledTimes(1)
    expect(subscriptions.suspendForNonpayment).toHaveBeenCalledWith(
      'a1',
      new Date('2026-11-25T00:00:00.000Z'),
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
