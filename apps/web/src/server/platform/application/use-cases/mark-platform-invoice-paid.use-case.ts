import {
  PlatformInvoiceAlreadyPaidError,
  PlatformInvoiceNotFoundError,
  TenantNotFoundError,
} from '../../domain/errors'
import { suspensionCutoff } from '../../domain/platform-invoice'
import type {
  MarkPlatformInvoicePaidInput,
  MarkPlatformInvoicePaidResult,
} from '../../types/platform-invoice'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { TenantAccountUpdate } from '../../types/platform-tenant-repository'
import type { PlatformSubscriptionRepository } from '../ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'

export class MarkPlatformInvoicePaidUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly subscriptions: PlatformSubscriptionRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: MarkPlatformInvoicePaidInput): Promise<MarkPlatformInvoicePaidResult> {
    const tenant = await this.tenants.findById(input.tenantId)
    if (!tenant) throw new TenantNotFoundError()
    const current = await this.subscriptions.findInvoice(tenant.id, input.invoiceId)
    if (!current) throw new PlatformInvoiceNotFoundError()
    if (current.status === 'PAID') throw new PlatformInvoiceAlreadyPaidError()
    const now = this.now()
    const paid = await this.subscriptions.markInvoicePaid(
      tenant.id,
      current.id,
      { paidAt: now, paidById: input.actor.id, paidByName: input.actor.name },
      await this.reactivationAfterPayment(tenant, current.id, input.actor.id, now),
    )
    if (!paid) throw new PlatformInvoiceAlreadyPaidError()

    return paid
  }

  private async reactivationAfterPayment(
    tenant: PlatformTenant,
    invoiceId: string,
    actorId: string,
    now: Date,
  ): Promise<TenantAccountUpdate | null> {
    if (tenant.status !== 'SUSPENDED') return null
    const [latest, otherOverdue] = await Promise.all([
      this.subscriptions.findLatestStatusChange(tenant.id),
      this.subscriptions.hasOpenInvoiceDueBefore(tenant.id, suspensionCutoff(now), invoiceId),
    ])
    if (latest?.toStatus !== 'SUSPENDED' || latest.reason !== 'NONPAYMENT') return null
    if (otherOverdue) return null

    return {
      expected: { accountType: tenant.accountType, status: 'SUSPENDED' },
      account: { accountType: tenant.accountType, status: 'ACTIVE', canceledAt: null },
      statusChange: {
        fromStatus: 'SUSPENDED',
        toStatus: 'ACTIVE',
        changedAt: now,
        changedById: actorId,
        reason: 'PAYMENT_RECEIVED',
      },
    }
  }
}
