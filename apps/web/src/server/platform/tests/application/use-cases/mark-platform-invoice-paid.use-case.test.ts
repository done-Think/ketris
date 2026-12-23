import { describe, expect, it, vi } from 'vitest'

import type { PlatformSubscriptionRepository } from '../../../application/ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { MarkPlatformInvoicePaidUseCase } from '../../../application/use-cases/mark-platform-invoice-paid.use-case'
import type {
  InvoiceReactivationRule,
  MarkPlatformInvoicePaidResult,
  PlatformInvoice,
} from '../../../types/platform-invoice'
import type { PlatformTenant } from '../../../types/platform-tenant'
import type {
  LatestTenantStatusChange,
  TenantAccountUpdate,
} from '../../../types/platform-tenant-repository'
import type { TenantStatus } from '../../../types/tenant-account'

const now = new Date('2026-12-22T12:00:00.000Z')
const createdAt = new Date('2026-11-01T00:00:00.000Z')
const actor = { id: 'admin-1', name: 'Ana Admin' }

function tenant(status: TenantStatus): PlatformTenant {
  return {
    id: 't1',
    name: 'Conta',
    slug: 'conta',
    accountType: 'AGENCY',
    status,
    canceledAt: null,
    accessUntil: null,
    billingExempt: false,
    createdAt,
  }
}

const openInvoice: PlatformInvoice = {
  id: 'inv-1',
  tenantId: 't1',
  referenceMonth: new Date('2026-12-01T00:00:00.000Z'),
  dueDate: new Date('2026-12-10T00:00:00.000Z'),
  accountType: 'AGENCY',
  usage: 3,
  includedUnits: 10,
  extraUnits: 0,
  basePrice: 199.99,
  extraAmount: 0,
  total: 199.99,
  status: 'OPEN',
  paidAt: null,
  paidByName: null,
  createdAt,
}

function createUseCase({
  status = 'ACTIVE' as TenantStatus,
  found = true,
  invoice = openInvoice as PlatformInvoice | null,
  latest = null as LatestTenantStatusChange | null,
  otherOverdue = false,
  raceLost = false,
} = {}) {
  const decisions: (TenantAccountUpdate | null)[] = []
  const tenants: PlatformTenantRepository = {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(found ? tenant(status) : null),
    updateAccount: vi.fn().mockResolvedValue(tenant('ACTIVE')),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn(),
  }
  const subscriptions: PlatformSubscriptionRepository = {
    findTrialsEndingBetween: vi.fn(),
    findBilledTenantIds: vi.fn(),
    createInvoices: vi.fn(),
    findTenantIdsWithOpenInvoicesDueBefore: vi.fn(),
    suspendForNonpayment: vi.fn(),
    findInvoice: vi.fn().mockResolvedValue(invoice),
    markInvoicePaid: vi
      .fn()
      .mockImplementation(
        async (
          _tenantId: string,
          _invoiceId: string,
          _payment: unknown,
          rule: InvoiceReactivationRule,
        ): Promise<MarkPlatformInvoicePaidResult | null> => {
          if (raceLost) return null
          const decision = rule.decide({
            tenant: tenant(status),
            latestStatusChange: latest,
            hasOverdueInvoice: otherOverdue,
          })
          decisions.push(decision)
          return {
            invoice: { ...openInvoice, status: 'PAID', paidAt: now, paidByName: actor.name },
            tenant: tenant(decision ? 'ACTIVE' : status),
          }
        },
      ),
    summarizeOpenInvoicesDueBefore: vi.fn(),
    findInvoicesByTenant: vi.fn(),
  }
  const useCase = new MarkPlatformInvoicePaidUseCase(tenants, subscriptions, () => now)

  return { useCase, tenants, subscriptions, decisions }
}

const input = { tenantId: 't1', invoiceId: 'inv-1', actor }

describe('MarkPlatformInvoicePaidUseCase', () => {
  it('records the payment with date and author without changing the active account', async () => {
    const { useCase, tenants, subscriptions, decisions } = createUseCase()

    const result = await useCase.execute(input)

    expect(result.invoice).toMatchObject({ status: 'PAID', paidByName: 'Ana Admin' })
    expect(result.tenant.status).toBe('ACTIVE')
    expect(subscriptions.findInvoice).toHaveBeenCalledWith('t1', 'inv-1')
    expect(subscriptions.markInvoicePaid).toHaveBeenCalledWith(
      't1',
      'inv-1',
      { paidAt: now, paidById: 'admin-1', paidByName: 'Ana Admin' },
      { overdueCutoff: new Date('2026-12-19T00:00:00.000Z'), decide: expect.any(Function) },
    )
    expect(decisions).toEqual([null])
    expect(tenants.updateAccount).not.toHaveBeenCalled()
  })

  it('reactivates the account suspended for nonpayment', async () => {
    const { useCase, decisions } = createUseCase({
      status: 'SUSPENDED',
      latest: { toStatus: 'SUSPENDED', reason: 'NONPAYMENT' },
    })

    expect((await useCase.execute(input)).tenant.status).toBe('ACTIVE')
    expect(decisions).toEqual([
      {
        expected: { accountType: 'AGENCY', status: 'SUSPENDED', billingExempt: false },
        account: {
          accountType: 'AGENCY',
          status: 'ACTIVE',
          canceledAt: null,
          billingExempt: false,
        },
        statusChange: {
          fromStatus: 'SUSPENDED',
          toStatus: 'ACTIVE',
          changedAt: now,
          changedById: 'admin-1',
          reason: 'PAYMENT_RECEIVED',
        },
        billingExemptChange: null,
      },
    ])
  })

  it.each([
    ['suspensa à mão', { toStatus: 'SUSPENDED', reason: null }, false],
    ['ainda com outra fatura vencida', { toStatus: 'SUSPENDED', reason: 'NONPAYMENT' }, true],
  ] as const)('keeps the %s account suspended', async (_label, latest, otherOverdue) => {
    const { useCase, decisions } = createUseCase({
      status: 'SUSPENDED',
      latest,
      otherOverdue,
    })

    expect((await useCase.execute(input)).tenant.status).toBe('SUSPENDED')
    expect(decisions).toEqual([null])
  })

  it('rejects an invoice from another tenant or a missing one with 404', async () => {
    const { useCase, subscriptions } = createUseCase({ invoice: null })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 404,
      code: 'PLATFORM_INVOICE_NOT_FOUND',
    })
    expect(subscriptions.markInvoicePaid).not.toHaveBeenCalled()
  })

  it('rejects a missing tenant with 404', async () => {
    const { useCase } = createUseCase({ found: false })

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: 'TENANT_NOT_FOUND' })
  })

  it('rejects an already paid invoice with 409', async () => {
    const { useCase, subscriptions } = createUseCase({
      invoice: { ...openInvoice, status: 'PAID' },
    })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 409,
      code: 'PLATFORM_INVOICE_ALREADY_PAID',
    })
    expect(subscriptions.markInvoicePaid).not.toHaveBeenCalled()
  })

  it('rejects with 409 when another payment paid the invoice between the read and the write', async () => {
    const { useCase, subscriptions } = createUseCase({ raceLost: true })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 409,
      code: 'PLATFORM_INVOICE_ALREADY_PAID',
    })
    expect(subscriptions.markInvoicePaid).toHaveBeenCalledOnce()
  })
})
