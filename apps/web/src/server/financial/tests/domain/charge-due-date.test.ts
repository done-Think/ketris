import { describe, expect, it } from 'vitest'

import { isDueDateInRange } from '@shared/contracts/financial/charge-due-date'

describe('isDueDateInRange', () => {
  const lateEveningInSaoPaulo = new Date('2026-12-08T02:30:00.000Z')

  it('aceita de 5 anos atrás até 10 anos à frente do dia de hoje em São Paulo', () => {
    expect(isDueDateInRange('2021-12-07', lateEveningInSaoPaulo)).toBe(true)
    expect(isDueDateInRange('2026-12-07', lateEveningInSaoPaulo)).toBe(true)
    expect(isDueDateInRange('2036-12-07', lateEveningInSaoPaulo)).toBe(true)
  })

  it('recusa o que passa da faixa, mesmo quando o UTC já virou o dia', () => {
    expect(isDueDateInRange('2021-12-06', lateEveningInSaoPaulo)).toBe(false)
    expect(isDueDateInRange('2036-12-08', lateEveningInSaoPaulo)).toBe(false)
    expect(isDueDateInRange('0001-01-01', lateEveningInSaoPaulo)).toBe(false)
    expect(isDueDateInRange('9999-12-31', lateEveningInSaoPaulo)).toBe(false)
  })
})
