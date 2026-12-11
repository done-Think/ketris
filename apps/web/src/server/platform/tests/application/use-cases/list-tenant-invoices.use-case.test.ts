import { describe, expect, it, vi } from 'vitest'

import type { PlatformSubscriptionRepository } from '../../../application/ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { ListTenantInvoicesUseCase } from '../../../application/use-cases/list-tenant-invoices.use-case'
import { TenantNotFoundError } from '../../../domain/errors'

function createUseCase(found: boolean) {
  const tenants: PlatformTenantRepository = {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(
      found
        ? {
            id: 't1',
            name: 'Conta',
            slug: 'conta',
            accountType: 'AGENCY',
            status: 'ACTIVE',
            canceledAt: null,
            createdAt: new Date('2026-10-01T00:00:00.000Z'),
          }
        : null,
    ),
    updateAccount: vi.fn(),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn(),
  }
  const subscriptions: PlatformSubscriptionRepository = {
    findTrialsEndingBy: vi.fn(),
    findBilledTenantIds: vi.fn(),
    createInvoices: vi.fn(),
    findTenantIdsWithOpenInvoicesDueBefore: vi.fn(),
    hasOpenInvoiceDueBefore: vi.fn(),
    findInvoice: vi.fn(),
    markInvoicePaid: vi.fn(),
    findLatestStatusChange: vi.fn(),
    summarizeOpenInvoicesDueBefore: vi.fn(),
    findInvoicesByTenant: vi.fn().mockResolvedValue([]),
  }

  return { useCase: new ListTenantInvoicesUseCase(tenants, subscriptions), subscriptions }
}

describe('ListTenantInvoicesUseCase', () => {
  it('lista só as faturas do tenant pedido', async () => {
    const { useCase, subscriptions } = createUseCase(true)

    await expect(useCase.execute('t1')).resolves.toEqual([])
    expect(subscriptions.findInvoicesByTenant).toHaveBeenCalledWith('t1')
  })

  it('responde 404 para tenant inexistente', async () => {
    const { useCase, subscriptions } = createUseCase(false)

    await expect(useCase.execute('t1')).rejects.toBeInstanceOf(TenantNotFoundError)
    expect(subscriptions.findInvoicesByTenant).not.toHaveBeenCalled()
  })
})
