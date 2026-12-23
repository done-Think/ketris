import { gatewayPaymentDate, paidPaymentId } from '../../domain/tenant-access-payment'
import type { AccessPaymentEvent } from '../../types/tenant-access-plan'
import type { TenantAccessPaymentRepository } from '../ports/tenant-access-payment-repository.port'

export class ReceiveAccessPaymentWebhookUseCase {
  constructor(
    private readonly payments: TenantAccessPaymentRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(event: AccessPaymentEvent): Promise<void> {
    const gatewayPaymentId = paidPaymentId(event)
    if (!gatewayPaymentId) return
    const payment = await this.payments.findByGatewayPaymentId(gatewayPaymentId)
    if (!payment) return

    await this.payments.markPaid({
      gatewayPaymentId,
      paidAt: (event.payment && gatewayPaymentDate(event.payment)) ?? this.now(),
      paymentMethod: event.payment?.billingType ?? null,
    })
  }
}
