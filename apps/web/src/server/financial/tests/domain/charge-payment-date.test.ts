import { describe, expect, it } from 'vitest'

import { isFuturePaymentDate } from '@shared/contracts/financial/charge-payment-date'

describe('isFuturePaymentDate', () => {
  const lateEveningInSaoPaulo = new Date('2026-12-02T02:30:00.000Z')
  const midnightInSaoPaulo = new Date('2026-12-02T03:00:00.000Z')

  it('aceita hoje e datas passadas no fuso de São Paulo', () => {
    expect(isFuturePaymentDate('2026-12-01', lateEveningInSaoPaulo)).toBe(false)
    expect(isFuturePaymentDate('2026-11-30', lateEveningInSaoPaulo)).toBe(false)
    expect(isFuturePaymentDate('2025-12-31', lateEveningInSaoPaulo)).toBe(false)
  })

  it('considera futuro o dia seguinte mesmo quando o UTC já virou o dia', () => {
    expect(isFuturePaymentDate('2026-12-02', lateEveningInSaoPaulo)).toBe(true)
    expect(isFuturePaymentDate('2027-01-01', lateEveningInSaoPaulo)).toBe(true)
  })

  it('libera o novo dia à meia-noite de São Paulo', () => {
    expect(isFuturePaymentDate('2026-12-02', midnightInSaoPaulo)).toBe(false)
    expect(isFuturePaymentDate('2026-12-03', midnightInSaoPaulo)).toBe(true)
  })
})
