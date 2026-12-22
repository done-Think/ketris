import { paidSubscriptionId } from '../../domain/tenant-subscription'
import type {
  SubscriptionPaymentEvent,
  SubscriptionWebhookOutcome,
} from '../../types/tenant-subscription'
import type { TenantSubscriptionRepository } from '../ports/tenant-subscription-repository.port'

export class ReceiveSubscriptionWebhookUseCase {
  constructor(
    private readonly subscriptions: TenantSubscriptionRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(event: SubscriptionPaymentEvent): Promise<SubscriptionWebhookOutcome> {
    const subscriptionId = paidSubscriptionId(event)
    const paymentId = event.payment?.id
    if (!subscriptionId || !paymentId) return 'IGNORED'
    const subscription = await this.subscriptions.findByGatewaySubscriptionId(subscriptionId)
    if (!subscription) return 'IGNORED'

    const activated = await this.subscriptions.activate(
      subscription.tenantId,
      this.now(),
      paymentId,
    )
    return activated ? 'ACTIVATED' : 'IGNORED'
  }
}
