import {
  AccessPaymentChangedError,
  AccessPaymentInAnalysisError,
  PaymentGatewayUnavailableError,
  SubscriptionBillingExemptError,
  SubscriptionPayerIncompleteError,
  TenantNotFoundError,
} from '../../domain/errors'
import { platformToday } from '../../domain/prepaid-access'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { StartAccessPaymentInput, StartedAccessPayment } from '../../types/tenant-access-plan'
import { assertSubscriptionManager } from '../assert-subscription-manager'
import { loadTenantAccess } from '../load-tenant-access'
import type { AccessPaymentGateway } from '../ports/access-payment-gateway.port'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type {
  StoredAccessPayment,
  TenantAccessPaymentRepository,
} from '../ports/tenant-access-payment-repository.port'

export class StartAccessPaymentUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly payments: TenantAccessPaymentRepository,
    private readonly gateway: AccessPaymentGateway,
    private readonly paymentAvailable: () => boolean,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: StartAccessPaymentInput): Promise<StartedAccessPayment> {
    assertSubscriptionManager(input.actorRole)
    const { tenant, plan } = await loadTenantAccess(this.tenants, this.plans, input.actorTenantId)
    if (tenant.billingExempt) throw new SubscriptionBillingExemptError()
    if (!this.paymentAvailable()) throw new PaymentGatewayUnavailableError()

    const pending = await this.payments.findPending(tenant.id)
    const status = pending ? await this.gateway.paymentState(pending.gatewayPaymentId) : null
    const state = status?.state ?? 'CLOSED'
    if (pending && status?.state === 'PAID') {
      await this.payments.markPaid({
        gatewayPaymentId: pending.gatewayPaymentId,
        paidAt: status.paidAt ?? this.now(),
        paymentMethod: status.paymentMethod,
      })
      return { pix: null, cardCheckout: null }
    }
    if (state === 'IN_ANALYSIS') throw new AccessPaymentInAnalysisError()
    const paymentId =
      pending && state === 'OPEN' && pending.value === plan.monthlyPrice
        ? pending.gatewayPaymentId
        : await this.createPayment(tenant, plan.monthlyPrice, pending)

    return input.paymentMethod === 'CREDIT_CARD'
      ? { pix: null, cardCheckout: await this.gateway.getCheckout(paymentId) }
      : { pix: await this.gateway.getPix(paymentId), cardCheckout: null }
  }

  private async createPayment(
    tenant: PlatformTenant,
    value: number,
    replaced: StoredAccessPayment | null,
  ): Promise<string> {
    const payer = await this.payments.findPayer(tenant.id)
    if (!payer) throw new TenantNotFoundError()
    if (!payer.email || !payer.cpfCnpj) throw new SubscriptionPayerIncompleteError()

    if (replaced) {
      await this.gateway.cancelPayment(replaced.gatewayPaymentId)
      await this.payments.cancel(replaced.gatewayPaymentId)
    }

    const customerId =
      (await this.payments.findCustomerId(tenant.id)) ??
      (await this.gateway.findOrCreateCustomer(payer))
    const created = await this.gateway.createPayment({
      customerId,
      value,
      dueDate: platformToday(this.now()).toISOString().slice(0, 10),
      tenantId: tenant.id,
    })
    const creation = await this.payments.create({
      gatewayPaymentId: created.paymentId,
      tenantId: tenant.id,
      gatewayCustomerId: customerId,
      value,
    })
    if (creation === 'CREATED') return created.paymentId

    await this.gateway.cancelPayment(created.paymentId)
    const winner = await this.payments.findPending(tenant.id)
    if (!winner) throw new AccessPaymentChangedError()
    return winner.gatewayPaymentId
  }
}
