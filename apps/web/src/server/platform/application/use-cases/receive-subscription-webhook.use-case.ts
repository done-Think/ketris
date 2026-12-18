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
    if (!subscriptionId) return 'IGNORED'
    const subscription = await this.subscriptions.findByGatewaySubscriptionId(subscriptionId)
    if (!subscription || subscription.status === 'ACTIVE') return 'IGNORED'

    const activated = await this.subscriptions.activate(subscription.tenantId, this.now())
    return activated ? 'ACTIVATED' : 'IGNORED'
  }
}
