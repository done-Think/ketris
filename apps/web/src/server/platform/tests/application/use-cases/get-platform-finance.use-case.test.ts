import { describe, expect, it, vi } from 'vitest'

import type { PlatformPlanRepository } from '../../../application/ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../../../application/ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { GetPlatformFinanceUseCase } from '../../../application/use-cases/get-platform-finance.use-case'

const createdAt = new Date(2026, 0, 10)
const now = new Date(2026, 9, 15, 12, 0)

function subscriptions(
  delinquency = { accounts: 0, amount: 0 },
  trials: Awaited<ReturnType<PlatformSubscriptionRepository['findTrialsEndingBetween']>> = [],
): PlatformSubscriptionRepository {
  return {
    findTrialsEndingBetween: vi.fn().mockResolvedValue(trials),
    findBilledTenantIds: vi.fn(),
    createInvoices: vi.fn(),
    findTenantIdsWithOpenInvoicesDueBefore: vi.fn(),
    suspendForNonpayment: vi.fn(),
    findInvoice: vi.fn(),
    markInvoicePaid: vi.fn(),
    summarizeOpenInvoicesDueBefore: vi.fn().mockResolvedValue(delinquency),
    findInvoicesByTenant: vi.fn(),
  }
}

describe('GetPlatformFinanceUseCase', () => {
  it('summarizes the revenue and lists the billable accounts from the highest monthly fee to the lowest', async () => {
    const tenantRepository: PlatformTenantRepository = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'b',
          name: 'Corretor',
          slug: 'corretor',
          accountType: 'BROKER',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
          createdAt,
        },
        {
          id: 'a',
          name: 'Imobiliária',
          slug: 'imobiliaria',
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
          createdAt,
        },
        {
          id: 'x',
          name: 'Conta interna isenta',
          slug: 'conta-interna',
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: true,
          createdAt,
        },
        {
          id: 'r',
          name: 'Locatários',
          slug: 'locatarios',
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
          createdAt,
        },
      ]),
      findById: vi.fn(),
      updateAccount: vi.fn(),
      findPage: vi.fn(),
      countByStatus: vi.fn(),
      findStatusChanges: vi.fn().mockResolvedValue([]),
      countUsage: vi.fn().mockResolvedValue(new Map([['b', { properties: 11, brokers: 1 }]])),
    }
    const planRepository: PlatformPlanRepository = {
      findAll: vi.fn().mockResolvedValue([
        {
          accountType: 'BROKER',
          monthlyPrice: 99.99,
          includedUnits: 10,
          extraUnitPrice: 9.99,
          updatedAt: createdAt,
        },
        {
          accountType: 'AGENCY',
          monthlyPrice: 199.99,
          includedUnits: 10,
          extraUnitPrice: 19.99,
          updatedAt: createdAt,
        },
      ]),
      update: vi.fn(),
    }

    const finance = await new GetPlatformFinanceUseCase(
      tenantRepository,
      planRepository,
      subscriptions(),
      () => now,
    ).execute()

    expect(finance.referenceDate).toBe(now)
    expect(finance.mrr).toBe(309.97)
    expect(finance.payingAccounts).toBe(2)
    expect(finance.accounts.map((account) => [account.id, account.monthlyCharge?.total])).toEqual([
      ['a', 199.99],
      ['b', 109.98],
    ])
  })

  it('measures churn from the history: reactivating does not erase the cancellation of the month', async () => {
    const tenantRepository: PlatformTenantRepository = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'a',
          name: 'Imobiliária A',
          slug: 'imobiliaria-a',
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
          createdAt,
        },
        {
          id: 'b',
          name: 'Imobiliária B',
          slug: 'imobiliaria-b',
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
          createdAt,
        },
      ]),
      findById: vi.fn(),
      updateAccount: vi.fn(),
      findPage: vi.fn(),
      countByStatus: vi.fn(),
      findStatusChanges: vi.fn().mockResolvedValue([
        {
          tenantId: 'a',
          fromStatus: 'ACTIVE',
          toStatus: 'CANCELED',
          changedAt: new Date('2026-10-05T12:00:00.000Z'),
        },
        {
          tenantId: 'a',
          fromStatus: 'CANCELED',
          toStatus: 'ACTIVE',
          changedAt: new Date('2026-10-07T12:00:00.000Z'),
        },
      ]),
      countUsage: vi.fn().mockResolvedValue(new Map()),
    }
    const planRepository: PlatformPlanRepository = {
      findAll: vi.fn().mockResolvedValue([
        {
          accountType: 'AGENCY',
          monthlyPrice: 199.99,
          includedUnits: 10,
          extraUnitPrice: 19.99,
          updatedAt: createdAt,
        },
      ]),
      update: vi.fn(),
    }

    const finance = await new GetPlatformFinanceUseCase(
      tenantRepository,
      planRepository,
      subscriptions(),
      () => new Date('2026-10-15T15:00:00.000Z'),
    ).execute()

    expect(finance).toMatchObject({
      mrr: 399.98,
      payingAccounts: 2,
      canceledThisMonth: 1,
      churnBaseAccounts: 2,
      churnRate: 1 / 2,
    })
    // Only the history the month needs: from 00:00 of Oct 1st in São Paulo (03:00 UTC) on.
    expect(tenantRepository.findStatusChanges).toHaveBeenCalledWith(
      new Date('2026-10-01T03:00:00.000Z'),
    )
  })

  it('sums the delinquency by the due date of today and lists the trials that ended in the last 30 days and the ones ending in 3 days', async () => {
    const referenceDate = new Date('2026-12-15T15:00:00.000Z')
    const trial = {
      id: 't',
      name: 'Em teste',
      slug: 'em-teste',
      accountType: 'BROKER' as const,
      status: 'TRIAL' as const,
      canceledAt: null,
      accessUntil: null,
      billingExempt: false,
      createdAt,
      trialEndsAt: new Date('2026-12-18T12:00:00.000Z'),
    }
    const renters = { ...trial, id: 'r', slug: 'locatarios' }
    const ended = { ...trial, id: 'e', trialEndsAt: new Date('2026-12-15T14:59:00.000Z') }
    const exempt = { ...ended, id: 'x', slug: 'conta-interna', billingExempt: true }
    const repository = subscriptions({ accounts: 2, amount: 349.98 }, [
      ended,
      exempt,
      trial,
      renters,
    ])
    const tenantRepository: PlatformTenantRepository = {
      findMany: vi.fn().mockResolvedValue([]),
      findById: vi.fn(),
      updateAccount: vi.fn(),
      findPage: vi.fn(),
      countByStatus: vi.fn(),
      findStatusChanges: vi.fn().mockResolvedValue([]),
      countUsage: vi.fn().mockResolvedValue(new Map()),
    }
    const planRepository: PlatformPlanRepository = {
      findAll: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    }

    const finance = await new GetPlatformFinanceUseCase(
      tenantRepository,
      planRepository,
      repository,
      () => referenceDate,
    ).execute()

    expect(finance.delinquency).toEqual({ accounts: 2, amount: 349.98 })
    expect(finance.trialsEndingSoon.map(({ id, expired }) => ({ id, expired }))).toEqual([
      { id: 'e', expired: true },
      { id: 't', expired: false },
    ])
    expect(repository.summarizeOpenInvoicesDueBefore).toHaveBeenCalledWith(
      new Date('2026-12-15T00:00:00.000Z'),
    )
    expect(repository.findTrialsEndingBetween).toHaveBeenCalledWith(
      new Date('2026-11-15T15:00:00.000Z'),
      new Date('2026-12-18T15:00:00.000Z'),
    )
  })
})
