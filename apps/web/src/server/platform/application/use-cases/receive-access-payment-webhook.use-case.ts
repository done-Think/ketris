import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import { CanceledAccessChargePaidError } from '../../domain/errors'
import { gatewayPaymentDate, paidPaymentId } from '../../domain/tenant-access-payment'
import type { AccessPaymentEvent } from '../../types/tenant-access-plan'
import type { TenantAccessPaymentRepository } from '../ports/tenant-access-payment-repository.port'

export class ReceiveAccessPaymentWebhookUseCase {
  constructor(
    private readonly payments: TenantAccessPaymentRepository,
    private readonly failures: FailureReporter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(event: AccessPaymentEvent): Promise<void> {
    const gatewayPaymentId = paidPaymentId(event)
    if (!gatewayPaymentId) return
    const payment = await this.payments.findByGatewayPaymentId(gatewayPaymentId)
    if (!payment) return

    const period = await this.payments.markPaid({
      gatewayPaymentId,
      paidAt: (event.payment && gatewayPaymentDate(event.payment)) ?? this.now(),
      paymentMethod: event.payment?.billingType ?? null,
    })
    if (period && payment.status === 'CANCELED')
      this.failures.report({
        module: 'platform',
        operation: 'canceled_access_charge_paid',
        level: 'warning',
        error: new CanceledAccessChargePaidError(),
        details: { gatewayPaymentId },
      })
  }
}
