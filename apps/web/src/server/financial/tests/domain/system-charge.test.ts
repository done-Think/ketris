import { describe, expect, it } from 'vitest'
import { assertValidSystemCharge } from '../../domain/system-charge'
import { ChargeInvalidSystemChargeError } from '../../domain/errors'

const dueDate = new Date('2031-01-05T00:00:00.000Z')

describe('assertValidSystemCharge', () => {
  it.each(['1750.75', '0.01', '9999999999.99', '2500'])('aceita o valor %s', (amount) => {
    expect(() => assertValidSystemCharge({ amount, dueDate })).not.toThrow()
  })

  it.each(['0', '-10', '0.001', '10000000000.00', 'abc', ''])('recusa o valor %s', (amount) => {
    expect(() => assertValidSystemCharge({ amount, dueDate })).toThrow(
      ChargeInvalidSystemChargeError,
    )
  })

  it('recusa vencimento inválido', () => {
    expect(() =>
      assertValidSystemCharge({ amount: '10.00', dueDate: new Date('invalid') }),
    ).toThrow(ChargeInvalidSystemChargeError)
  })

  it('recusa vencimento que não é data de calendário (meia-noite UTC)', () => {
    expect(() =>
      assertValidSystemCharge({
        amount: '10.00',
        dueDate: new Date('2031-01-05T03:00:00.000Z'),
      }),
    ).toThrow(ChargeInvalidSystemChargeError)
  })
})
