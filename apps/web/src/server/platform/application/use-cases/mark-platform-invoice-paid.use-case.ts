import {
  PlatformInvoiceAlreadyPaidError,
  PlatformInvoiceNotFoundError,
  TenantNotFoundError,
} from '../../domain/errors'
import { suspensionCutoff } from '../../domain/platform-invoice'
import type {
  MarkPlatformInvoicePaidInput,
  MarkPlatformInvoicePaidResult,
  PaidInvoiceAccountState,
} from '../../types/platform-invoice'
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
      {
        overdueCutoff: suspensionCutoff(now),
        decide: (state) => this.reactivationAfterPayment(state, input.actor.id, now),
      },
    )
    if (!paid) throw new PlatformInvoiceAlreadyPaidError()

    return paid
  }

  private reactivationAfterPayment(
    { tenant, latestStatusChange, hasOverdueInvoice }: PaidInvoiceAccountState,
    actorId: string,
    now: Date,
  ): TenantAccountUpdate | null {
    if (tenant.status !== 'SUSPENDED' || hasOverdueInvoice) return null
    if (latestStatusChange?.toStatus !== 'SUSPENDED' || latestStatusChange.reason !== 'NONPAYMENT')
      return null

    return {
      expected: {
        accountType: tenant.accountType,
        status: 'SUSPENDED',
        billingExempt: tenant.billingExempt,
      },
      account: {
        accountType: tenant.accountType,
        status: 'ACTIVE',
        canceledAt: null,
        billingExempt: tenant.billingExempt,
      },
      statusChange: {
        fromStatus: 'SUSPENDED',
        toStatus: 'ACTIVE',
        changedAt: now,
        changedById: actorId,
        reason: 'PAYMENT_RECEIVED',
      },
      billingExemptChange: null,
    }
  }
}
