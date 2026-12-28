import { resolveLocale } from '@/i18n/routing'
import type { Mailer } from '@server/shared/email/mailer.port'
import { describeFailure } from '@server/shared/observability/describe-failure'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import { chargeDueDate, shouldCreateCharge } from '../../domain/access-charge-schedule'
import { PlatformPlanNotFoundError } from '../../domain/errors'
import { isBillableTenant, planForAccountType } from '../../domain/platform-plan'
import { platformToday } from '../../domain/prepaid-access'
import type { PlatformPlan } from '../../types/platform-plan'
import type { AccessBillingRunResult, CompleteAccessPayer } from '../../types/tenant-access-plan'
import { buildAccessChargeEmail } from '../access-charge-email'
import { completeAccessPayer, createAccessCharge } from '../access-charge'
import { buildAccessPlanLink } from '../access-plan-link'
import type { AccessPaymentGateway } from '../ports/access-payment-gateway.port'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type {
  AccessChargeCandidate,
  StoredAccessPayment,
  TenantAccessPaymentRepository,
} from '../ports/tenant-access-payment-repository.port'

export class RunAccessBillingUseCase {
  constructor(
    private readonly plans: PlatformPlanRepository,
    private readonly payments: TenantAccessPaymentRepository,
    private readonly gateway: AccessPaymentGateway,
    private readonly mailer: Mailer,
    private readonly failures: FailureReporter,
    private readonly paymentAvailable: () => boolean,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<AccessBillingRunResult> {
    const result: AccessBillingRunResult = { chargesCreated: 0, chargesCanceled: 0, emailsSent: 0 }
    if (!this.paymentAvailable()) return result
    const today = platformToday(this.now())

    for (const payment of await this.payments.findExpiredPending(today)) {
      try {
        if (await this.closeExpiredCharge(payment)) result.chargesCanceled += 1
      } catch (error) {
        this.reportFailure('close_access_charge', error)
      }
    }

    const [candidates, plans] = await Promise.all([
      this.payments.findChargeCandidates(),
      this.plans.findAll(),
    ])
    for (const tenant of candidates.filter(isBillableTenant)) {
      const dueDate = chargeDueDate(tenant)
      if (!dueDate || !shouldCreateCharge(dueDate, today, tenant.status)) continue
      try {
        const charged = await this.chargeTenant(tenant, plans, dueDate)
        if (!charged) continue
        result.chargesCreated += 1
        if (await this.sendChargeEmail(charged.payer, charged.value, dueDate))
          result.emailsSent += 1
      } catch (error) {
        this.reportFailure('create_access_charge', error)
      }
    }

    return result
  }

  private async closeExpiredCharge(payment: StoredAccessPayment): Promise<boolean> {
    const status = await this.gateway.paymentState(payment.gatewayPaymentId)
    if (status.state === 'PAID') {
      await this.payments.markPaid({
        gatewayPaymentId: payment.gatewayPaymentId,
        paidAt: status.paidAt ?? this.now(),
        paymentMethod: status.paymentMethod,
      })
      return false
    }
    if (status.state === 'IN_ANALYSIS') return false
    await this.gateway.cancelPayment(payment.gatewayPaymentId)
    await this.payments.cancel(payment.gatewayPaymentId)
    return true
  }

  private async chargeTenant(tenant: AccessChargeCandidate, plans: PlatformPlan[], dueDate: Date) {
    if (await this.payments.findPending(tenant.id)) return null
    const plan = planForAccountType(plans, tenant.accountType)
    if (!plan) throw new PlatformPlanNotFoundError()
    const owner = await this.payments.findPayer(tenant.id)
    const payer = owner ? completeAccessPayer(owner) : null
    if (!payer) return null
    const charge = await createAccessCharge(this.payments, this.gateway, {
      tenantId: tenant.id,
      payer,
      value: plan.monthlyPrice,
      dueDate,
    })
    return charge.creation === 'CREATED' ? { payer, charge, value: plan.monthlyPrice } : null
  }

  private async sendChargeEmail(
    payer: CompleteAccessPayer,
    value: number,
    dueDate: Date,
  ): Promise<boolean> {
    try {
      const locale = resolveLocale(payer.locale ?? undefined)
      const email = await buildAccessChargeEmail({
        locale,
        name: payer.name,
        value,
        dueDate,
        planUrl: buildAccessPlanLink(locale),
      })
      await this.mailer.send({ to: payer.email, ...email })
      return true
    } catch (error) {
      this.reportFailure('access_charge_email', error)
      return false
    }
  }

  private reportFailure(operation: string, error: unknown) {
    console.error(`[platform] ${operation} failed.`, describeFailure(error))
    this.failures.report({ module: 'platform', operation, error })
  }
}
