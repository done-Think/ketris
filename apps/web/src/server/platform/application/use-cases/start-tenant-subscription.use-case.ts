import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import {
  PaymentGatewayUnavailableError,
  PlatformPlanNotFoundError,
  SubscriptionAlreadyActiveError,
  SubscriptionBillingExemptError,
  SubscriptionPayerIncompleteError,
  TenantNotFoundError,
} from '../../domain/errors'
import { PLATFORM_TIME_ZONE } from '../../domain/platform-calendar'
import {
  hasActiveSubscription,
  SUBSCRIPTION_DESCRIPTION,
  toSubscriptionPayer,
} from '../../domain/tenant-subscription'
import type { PlatformTenant } from '../../types/platform-tenant'
import type {
  StartedTenantSubscription,
  StartTenantSubscriptionInput,
  SubscriptionPaymentMethod,
} from '../../types/tenant-subscription'
import { assertSubscriptionManager } from '../assert-subscription-manager'
import { loadTenantSubscription, toSubscriptionState } from '../load-tenant-subscription-state'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { SubscriptionGateway } from '../ports/subscription-gateway.port'
import type {
  StoredTenantSubscription,
  TenantSubscriptionRepository,
} from '../ports/tenant-subscription-repository.port'

export class StartTenantSubscriptionUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly subscriptions: TenantSubscriptionRepository,
    private readonly gateway: SubscriptionGateway,
    private readonly paymentAvailable: () => boolean,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: StartTenantSubscriptionInput): Promise<StartedTenantSubscription> {
    assertSubscriptionManager(input.actorRole)
    const { tenant, subscription: existing } = await loadTenantSubscription(
      this.tenants,
      this.subscriptions,
      input.actorTenantId,
    )
    if (tenant.billingExempt) throw new SubscriptionBillingExemptError()
    if (hasActiveSubscription(tenant.status)) throw new SubscriptionAlreadyActiveError()
    if (!this.paymentAvailable()) throw new PaymentGatewayUnavailableError()

    const subscription = existing
      ? await this.withPaymentMethod(existing, input.paymentMethod)
      : await this.subscribe(tenant, input.paymentMethod)
    const { gatewaySubscriptionId } = subscription
    const payment =
      input.paymentMethod === 'CREDIT_CARD'
        ? {
            pix: null,
            cardCheckout: await this.gateway.findOpenCardCheckout(gatewaySubscriptionId),
          }
        : { pix: await this.gateway.findOpenPix(gatewaySubscriptionId), cardCheckout: null }

    return { subscription: toSubscriptionState(tenant, subscription, true), ...payment }
  }

  private async withPaymentMethod(
    subscription: StoredTenantSubscription,
    paymentMethod: SubscriptionPaymentMethod,
  ): Promise<StoredTenantSubscription> {
    await this.gateway.changePaymentMethod(subscription.gatewaySubscriptionId, paymentMethod)
    return subscription
  }

  private async subscribe(
    tenant: PlatformTenant,
    paymentMethod: SubscriptionPaymentMethod,
  ): Promise<StoredTenantSubscription> {
    const plan = (await this.plans.findAll()).find(
      (candidate) => candidate.accountType === tenant.accountType,
    )
    if (!plan) throw new PlatformPlanNotFoundError()
    const payerRecord = await this.subscriptions.findPayer(tenant.id)
    if (!payerRecord) throw new TenantNotFoundError()
    const payer = toSubscriptionPayer(payerRecord)
    if (!payer) throw new SubscriptionPayerIncompleteError()

    const created = await this.gateway.createMonthlySubscription({
      tenantId: tenant.id,
      payer,
      value: plan.monthlyPrice,
      firstDueDate: calendarDateInTimeZone(this.now(), PLATFORM_TIME_ZONE)
        .toISOString()
        .slice(0, 10),
      description: SUBSCRIPTION_DESCRIPTION,
      paymentMethod,
    })
    const saved = await this.subscriptions.create({
      tenantId: tenant.id,
      accountType: tenant.accountType,
      monthlyPrice: plan.monthlyPrice,
      gatewayCustomerId: created.customerId,
      gatewaySubscriptionId: created.subscriptionId,
    })
    if (saved) return saved

    const winner = await this.subscriptions.findByTenant(tenant.id)
    if (!winner) throw new TenantNotFoundError()
    return this.withPaymentMethod(winner, paymentMethod)
  }
}
