import { hasPaidAccess, platformToday } from '../../domain/prepaid-access'
import type { TenantAccessActor, TenantAccessPlan } from '../../types/tenant-access-plan'
import { assertSubscriptionManager } from '../assert-subscription-manager'
import { loadTenantAccess } from '../load-tenant-access'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { TenantAccessPaymentRepository } from '../ports/tenant-access-payment-repository.port'

export class GetTenantAccessPlanUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly payments: TenantAccessPaymentRepository,
    private readonly paymentAvailable: () => boolean,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: TenantAccessActor): Promise<TenantAccessPlan> {
    assertSubscriptionManager(input.actorRole)
    const [{ tenant, plan }, pending] = await Promise.all([
      loadTenantAccess(this.tenants, this.plans, input.actorTenantId),
      this.payments.findPending(input.actorTenantId),
    ])

    return {
      accessUntil: tenant.accessUntil,
      hasAccess: hasPaidAccess(tenant, platformToday(this.now())),
      billingExempt: tenant.billingExempt,
      monthlyPrice: plan.monthlyPrice,
      paymentAvailable: this.paymentAvailable(),
      pendingPaymentId: pending?.gatewayPaymentId ?? null,
      pendingValue: pending?.value ?? null,
      pendingDueDate: pending?.dueDate ?? null,
    }
  }
}
