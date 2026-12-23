import { describe, expect, it } from 'vitest'

import {
  ACCESS_PAYMENT_DESCRIPTION,
  GATEWAY_PAYMENT_PAYER_NAME,
  paidPaymentId,
} from '../../domain/tenant-access-payment'

describe('paidPaymentId', () => {
  it.each(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'])('returns the payment id for %s', (event) => {
    expect(paidPaymentId({ event, payment: { id: 'pay_1' } })).toBe('pay_1')
  })

  it('returns null for an event that is not a paid event', () => {
    expect(paidPaymentId({ event: 'PAYMENT_CREATED', payment: { id: 'pay_1' } })).toBeNull()
  })

  it('returns null when the event has no payment', () => {
    expect(paidPaymentId({ event: 'PAYMENT_RECEIVED' })).toBeNull()
  })

  it('exposes the access payment texts', () => {
    expect(ACCESS_PAYMENT_DESCRIPTION).toBe('Ketris - 1 mês de acesso')
    expect(GATEWAY_PAYMENT_PAYER_NAME).toBe('Pagamento Asaas')
  })
})
