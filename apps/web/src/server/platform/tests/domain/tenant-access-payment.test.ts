import { describe, expect, it } from 'vitest'

import { platformToday } from '../../domain/prepaid-access'
import {
  ACCESS_PAYMENT_DESCRIPTION,
  gatewayPaymentDate,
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
  })
})

describe('gatewayPaymentDate', () => {
  it('maps a date-only value to the same Brasília day', () => {
    const date = gatewayPaymentDate({ id: 'pay_1', paymentDate: '2027-03-08' })

    expect(date).toEqual(new Date('2027-03-08T12:00:00.000Z'))
    expect(platformToday(date as Date)).toEqual(new Date('2027-03-08T00:00:00.000Z'))
  })

  it('prefers the client payment date, then the payment date, then the confirmed date', () => {
    expect(
      gatewayPaymentDate({
        id: 'pay_1',
        clientPaymentDate: '2027-03-06',
        paymentDate: '2027-03-07',
        confirmedDate: '2027-03-08',
      }),
    ).toEqual(new Date('2027-03-06T12:00:00.000Z'))
    expect(
      gatewayPaymentDate({ id: 'pay_1', paymentDate: '2027-03-07', confirmedDate: '2027-03-08' }),
    ).toEqual(new Date('2027-03-07T12:00:00.000Z'))
    expect(gatewayPaymentDate({ id: 'pay_1', confirmedDate: '2027-03-08' })).toEqual(
      new Date('2027-03-08T12:00:00.000Z'),
    )
  })

  it.each([
    { id: 'pay_1' },
    { id: 'pay_1', paymentDate: null },
    { id: 'pay_1', paymentDate: '08/03/2027' },
    { id: 'pay_1', paymentDate: '2027-02-30' },
  ])('returns null without a valid date (%o)', (payment) => {
    expect(gatewayPaymentDate(payment)).toBeNull()
  })
})
