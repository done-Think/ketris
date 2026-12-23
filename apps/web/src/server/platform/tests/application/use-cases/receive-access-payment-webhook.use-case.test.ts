import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import { ReceiveAccessPaymentWebhookUseCase } from '../../../application/use-cases/receive-access-payment-webhook.use-case'
import { extendPaidAccess, platformToday } from '../../../domain/prepaid-access'
import { createAccessPayments, pendingAccessPayment } from '../../fixtures/tenant-access-plan'

const paidAt = new Date('2026-12-18T01:00:00.000Z')
const now = () => paidAt
const period = { accessUntil: new Date('2027-01-17T00:00:00.000Z'), accessAnchorDay: 17 }

describe('ReceiveAccessPaymentWebhookUseCase', () => {
  let failures: FailureReporter

  beforeEach(() => {
    failures = { report: vi.fn() }
  })

  function storedPayments(markPaid = vi.fn().mockResolvedValue(period)) {
    return createAccessPayments({
      findByGatewayPaymentId: vi.fn().mockResolvedValue(pendingAccessPayment()),
      markPaid,
    })
  }

  it('extends access for a stored pending payment', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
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

  it('uses the Asaas payment date, not the arrival time', async () => {
    const payments = storedPayments()
    const arrival = () => new Date('2027-03-12T15:00:00.000Z')

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, arrival).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', billingType: 'PIX', paymentDate: '2027-03-08' },
    })

    const paidOn = new Date('2027-03-08T12:00:00.000Z')
    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_1',
      paidAt: paidOn,
      paymentMethod: 'PIX',
    })
    expect(
      extendPaidAccess({
        today: platformToday(paidOn),
        accessUntil: new Date('2027-03-10T00:00:00.000Z'),
        accessAnchorDay: 10,
        trialEndsAt: null,
        status: 'ACTIVE',
      }).accessUntil,
    ).toEqual(new Date('2027-04-10T00:00:00.000Z'))
  })

  it('uses the arrival time when the event has no payment date', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', paymentDate: null },
    })

    expect(payments.markPaid).toHaveBeenCalledWith(expect.objectContaining({ paidAt }))
  })

  it('stores no payment method when the event has none', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1' },
    })

    expect(payments.markPaid).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: null }))
  })

  it('ignores unknown payment ids', async () => {
    const payments = createAccessPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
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

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute(event)

    expect(payments.findByGatewayPaymentId).not.toHaveBeenCalled()
    expect(payments.markPaid).not.toHaveBeenCalled()
  })

  it('second event for the same payment does nothing', async () => {
    const payments = storedPayments(vi.fn().mockResolvedValueOnce(period).mockResolvedValue(null))
    const useCase = new ReceiveAccessPaymentWebhookUseCase(payments, failures, now)

    await useCase.execute({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } })
    await expect(
      useCase.execute({ event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }),
    ).resolves.toBeUndefined()

    expect(payments.markPaid).toHaveBeenCalledTimes(2)
  })

  it('grants the month when a canceled charge is paid', async () => {
    const payments = createAccessPayments({
      findByGatewayPaymentId: vi
        .fn()
        .mockResolvedValue(pendingAccessPayment({ status: 'CANCELED' })),
      markPaid: vi.fn().mockResolvedValue(period),
    })

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', billingType: 'PIX' },
    })

    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_1',
      paidAt,
      paymentMethod: 'PIX',
    })
    expect(failures.report).toHaveBeenCalledTimes(1)
    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'platform',
        operation: 'canceled_access_charge_paid',
        level: 'warning',
        details: { gatewayPaymentId: 'pay_1' },
      }),
    )
  })

  it('does not grant twice a canceled charge', async () => {
    const payments = createAccessPayments({
      findByGatewayPaymentId: vi
        .fn()
        .mockResolvedValue(pendingAccessPayment({ status: 'CANCELED' })),
      markPaid: vi.fn().mockResolvedValueOnce(period).mockResolvedValue(null),
    })
    const useCase = new ReceiveAccessPaymentWebhookUseCase(payments, failures, now)

    await useCase.execute({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } })
    await useCase.execute({ event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } })

    expect(failures.report).toHaveBeenCalledTimes(1)
  })

  it('does not report a pending charge that is paid', async () => {
    const payments = storedPayments()

    await new ReceiveAccessPaymentWebhookUseCase(payments, failures, now).execute({
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1' },
    })

    expect(failures.report).not.toHaveBeenCalled()
  })
})
