import { chargePlatformTenants } from '../../domain/platform-tenant.entity'
import {
  billingMonthStart,
  draftInvoices,
  invoicePeriod,
  suspensionCutoff,
  tenantsActivatedSince,
} from '../../domain/platform-invoice'
import { isBillableTenant } from '../../domain/platform-plan'
import type { PlatformBillingRunResult } from '../../types/platform-invoice'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { TenantSubscriptionRepository } from '../ports/tenant-subscription-repository.port'

export class RunPlatformBillingUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly subscriptions: PlatformSubscriptionRepository,
    private readonly tenantSubscriptions: TenantSubscriptionRepository,
    private readonly autoSuspensionEnabled: () => boolean,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<PlatformBillingRunResult> {
    const now = this.now()
    const [tenants, subscribed] = await Promise.all([
      this.tenants.findMany(),
      this.tenantSubscriptions.findSubscribedTenantIds(),
    ])
    const billable = tenants.filter(
      (tenant) =>
        tenant.status === 'ACTIVE' && isBillableTenant(tenant) && !subscribed.has(tenant.id),
    )
    const invoicesCreated = await this.issueInvoices(billable, now)
    const suspended = this.autoSuspensionEnabled() ? await this.suspendOverdue(billable, now) : 0

    return { invoicesCreated, suspended }
  }

  private async issueInvoices(active: PlatformTenant[], now: Date): Promise<number> {
    const period = invoicePeriod(now)
    const monthStart = billingMonthStart(now)
    const [billed, statusChanges] = await Promise.all([
      this.subscriptions.findBilledTenantIds(period.referenceMonth),
      this.tenants.findStatusChanges(monthStart),
    ])
    const activatedThisMonth = tenantsActivatedSince(active, statusChanges, monthStart)
    const pending = active.filter(
      (tenant) => !billed.has(tenant.id) && !activatedThisMonth.has(tenant.id),
    )
    if (pending.length === 0) return 0
    const [plans, usage] = await Promise.all([
      this.plans.findAll(),
      this.tenants.countUsage(pending.map((tenant) => tenant.id)),
    ])

    return this.subscriptions.createInvoices(
      draftInvoices(chargePlatformTenants(pending, plans, usage), period),
    )
  }

  private async suspendOverdue(active: PlatformTenant[], now: Date): Promise<number> {
    const cutoff = suspensionCutoff(now)
    const overdue = await this.subscriptions.findTenantIdsWithOpenInvoicesDueBefore(cutoff)
    let suspended = 0
    for (const tenant of active.filter((candidate) => overdue.has(candidate.id))) {
      const updated = await this.subscriptions.suspendForNonpayment(tenant.id, cutoff, {
        fromStatus: 'ACTIVE',
        toStatus: 'SUSPENDED',
        changedAt: now,
        changedById: null,
        reason: 'NONPAYMENT',
      })
      if (updated) suspended += 1
    }

    return suspended
  }
}
