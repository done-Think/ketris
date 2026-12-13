import { chargePlatformTenants } from '../../domain/platform-tenant.entity'
import {
  billingMonthStart,
  draftInvoices,
  invoicePeriod,
  tenantsActivatedSince,
} from '../../domain/platform-invoice'
import { isBillableTenant } from '../../domain/platform-plan'
import type { PlatformBillingRunResult } from '../../types/platform-invoice'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'

export class RunPlatformBillingUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly subscriptions: PlatformSubscriptionRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<PlatformBillingRunResult> {
    const now = this.now()
    const trialsEnded = await this.endTrials(now)
    const invoicesCreated = await this.issueInvoices(now)

    return { trialsEnded, invoicesCreated }
  }

  private async endTrials(now: Date): Promise<number> {
    const trials = await this.subscriptions.findTrialsEndingBy(now)
    let ended = 0
    for (const tenant of trials.filter((trial) => isBillableTenant(trial.slug))) {
      const updated = await this.tenants.updateAccount(
        tenant.id,
        { accountType: tenant.accountType, status: 'TRIAL' },
        { accountType: tenant.accountType, status: 'ACTIVE', canceledAt: null },
        { fromStatus: 'TRIAL', toStatus: 'ACTIVE', changedAt: now, changedById: null },
      )
      if (updated) ended += 1
    }

    return ended
  }

  private async issueInvoices(now: Date): Promise<number> {
    const period = invoicePeriod(now)
    const monthStart = billingMonthStart(now)
    const [tenants, billed, statusChanges] = await Promise.all([
      this.tenants.findMany(),
      this.subscriptions.findBilledTenantIds(period.referenceMonth),
      this.tenants.findStatusChanges(monthStart),
    ])
    const activatedThisMonth = tenantsActivatedSince(tenants, statusChanges, monthStart)
    const pending = tenants.filter(
      (tenant) =>
        tenant.status === 'ACTIVE' &&
        isBillableTenant(tenant.slug) &&
        !billed.has(tenant.id) &&
        !activatedThisMonth.has(tenant.id),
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
}
