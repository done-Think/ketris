import { describe, expect, it, vi } from 'vitest'

import { ReceiveAccessPaymentWebhookUseCase } from '../../../application/use-cases/receive-access-payment-webhook.use-case'
import { createAccessPayments, pendingAccessPayment } from '../../fixtures/tenant-access-plan'

const paidAt = new Date('2026-12-18T01:00:00.000Z')
const now = () => paidAt
const period = { accessUntil: new Date('2027-01-17T00:00:00.000Z'), accessAnchorDay: 17 }

describe('ReceiveAccessPaymentWebhookUseCase', () => {
  function storedPayments(markPaid = vi.fn().mockResolvedValue(period)) {
    return createAccessPayments({
      findByGatewayPaymentId: vi.fn().mockResolvedValue(pendingAccessPayment()),
      markPaid,
    })
  }

  it('extends access for a stored pending payment', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, now).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', billingType: 'PIX' },
    })

    expect(payments.findByGatewayPaymentId).toHaveBeenCalledWith('pay_1')
    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_1',
      paidAt,
      paymentMethod: 'PIX',
    })
  })

  it('stores no payment method when the event has none', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, now).execute({
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1' },
    })

    expect(payments.markPaid).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: null }))
  })

  it('ignores unknown payment ids', async () => {
    const payments = createAccessPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, now).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_contract' },
    })

    expect(payments.findByGatewayPaymentId).toHaveBeenCalledWith('pay_contract')
    expect(payments.markPaid).not.toHaveBeenCalled()
  })

  it.each([
    { event: 'PAYMENT_CREATED', payment: { id: 'pay_1' } },
    { event: 'PAYMENT_OVERDUE', payment: { id: 'pay_1' } },
    { event: 'PAYMENT_RECEIVED' },
  ])('ignores events that are not payments received (%o)', async (event) => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, now).execute(event)

    expect(payments.findByGatewayPaymentId).not.toHaveBeenCalled()
    expect(payments.markPaid).not.toHaveBeenCalled()
  })

  it('second event for the same payment does nothing', async () => {
    const payments = storedPayments(vi.fn().mockResolvedValueOnce(period).mockResolvedValue(null))
    const useCase = new ReceiveAccessPaymentWebhookUseCase(payments, now)

    await useCase.execute({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } })
    await expect(
      useCase.execute({ event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }),
    ).resolves.toBeUndefined()

    expect(payments.markPaid).toHaveBeenCalledTimes(2)
  })
})
