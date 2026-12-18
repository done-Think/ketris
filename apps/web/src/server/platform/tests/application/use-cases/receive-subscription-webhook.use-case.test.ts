import { describe, expect, it } from 'vitest'

import { ReceiveSubscriptionWebhookUseCase } from '../../../application/use-cases/receive-subscription-webhook.use-case'
import { createSubscriptions, pendingSubscription } from '../../fixtures/tenant-subscription'

const now = () => new Date('2026-12-18T01:00:00.000Z')

describe('ReceiveSubscriptionWebhookUseCase', () => {
  const received = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', subscription: 'sub_1' } }

  it('activates the subscription and the account when the Pix is received', async () => {
    const subscriptions = createSubscriptions({
      findByGatewaySubscriptionId: async () => pendingSubscription(),
    })

    const outcome = await new ReceiveSubscriptionWebhookUseCase(subscriptions, now).execute(
      received,
    )

    expect(outcome).toBe('ACTIVATED')
    expect(subscriptions.activate).toHaveBeenCalledWith('t1', now())
  })

  it.each([
    ['a contract charge payment', { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_2' } }],
    ['another event', { ...received, event: 'PAYMENT_CREATED' }],
    ['an unknown subscription', received],
  ])('ignores %s', async (_label, event) => {
    const subscriptions = createSubscriptions()

    const outcome = await new ReceiveSubscriptionWebhookUseCase(subscriptions, now).execute(event)

    expect(outcome).toBe('IGNORED')
    expect(subscriptions.activate).not.toHaveBeenCalled()
  })

  it('ignores a resent event for an active subscription', async () => {
    const subscriptions = createSubscriptions({
      findByGatewaySubscriptionId: async () => pendingSubscription({ status: 'ACTIVE' }),
    })

    const outcome = await new ReceiveSubscriptionWebhookUseCase(subscriptions, now).execute(
      received,
    )

    expect(outcome).toBe('IGNORED')
    expect(subscriptions.activate).not.toHaveBeenCalled()
  })
})
