import { describe, expect, it } from 'vitest'

import {
  assertCanDeleteCharge,
  assertCanEditCharge,
  assertCanReversePayment,
  assertCanSettleCharge,
  changedChargeFields,
  lateFeeWaiverFields,
  statusAfterPaymentReversal,
} from '../../domain/charge-workflow'
import {
  ChargeAlreadySettledError,
  ChargeNothingToWaiveError,
  ChargeHasMovementError,
  ChargeLockedError,
  ChargeNotPaidError,
} from '../../domain/errors'
import { storedCharge } from '../fixtures/charge'

describe('changedChargeFields', () => {
  it('só lista o que mudou de verdade', () => {
    const charge = storedCharge()
    expect(
      changedChargeFields(charge, {
        description: charge.description,
        amount: 3000,
        dueDate: new Date(charge.dueDate),
        type: 'PAYABLE',
      }),
    ).toEqual(['type', 'amount'])
  })
})

describe('assertCanEditCharge', () => {
  it('libera tudo enquanto a cobrança está em aberto', () => {
    expect(() => assertCanEditCharge(storedCharge(), ['amount', 'dueDate'])).not.toThrow()
  })

  it.each(['PAID', 'CANCELED'] as const)('%s só aceita mudar a descrição', (storedStatus) => {
    const charge = storedCharge({ storedStatus })
    expect(() => assertCanEditCharge(charge, ['description'])).not.toThrow()
    expect(() => assertCanEditCharge(charge, ['description', 'amount'])).toThrow(ChargeLockedError)
  })
})

describe('assertCanSettleCharge', () => {
  it.each(['PAID', 'CANCELED'] as const)('bloqueia pagar ou cancelar quando %s', (storedStatus) => {
    expect(() => assertCanSettleCharge(storedCharge({ storedStatus }))).toThrow(
      ChargeAlreadySettledError,
    )
  })
})

describe('assertCanReversePayment', () => {
  it('só estorna cobrança paga', () => {
    expect(() => assertCanReversePayment(storedCharge({ storedStatus: 'PAID' }))).not.toThrow()
    expect(() => assertCanReversePayment(storedCharge())).toThrow(ChargeNotPaidError)
  })
})

describe('assertCanDeleteCharge', () => {
  it('exclui só em aberto e sem movimento', () => {
    expect(() => assertCanDeleteCharge(storedCharge(), false)).not.toThrow()
    expect(() => assertCanDeleteCharge(storedCharge(), true)).toThrow(ChargeHasMovementError)
    expect(() => assertCanDeleteCharge(storedCharge({ storedStatus: 'PAID' }), false)).toThrow(
      ChargeHasMovementError,
    )
  })
})

describe('statusAfterPaymentReversal', () => {
  it.each([
    ['PENDING', 'PENDING'],
    ['SCHEDULED', 'SCHEDULED'],
    ['PAID', 'PENDING'],
    ['CANCELED', 'PENDING'],
    [null, 'PENDING'],
  ] as const)('volta de %s para %s', (statusBeforePayment, expected) => {
    expect(statusAfterPaymentReversal(statusBeforePayment)).toBe(expected)
  })
})

describe('lateFeeWaiverFields', () => {
  const rates = { lateFeeRate: 2, monthlyInterestRate: 1 }
  const both = { waiveLateFee: true, waiveInterest: true }
  const lateDay = new Date('2026-11-20T00:00:00.000Z')

  it('dispensa só o que ainda não foi dispensado', () => {
    expect(lateFeeWaiverFields(storedCharge({ lateFeeRates: rates }), both, lateDay)).toEqual([
      'lateFee',
      'interest',
    ])
    expect(
      lateFeeWaiverFields(
        storedCharge({ lateFeeRates: rates, waivers: { lateFee: true, interest: false } }),
        both,
        lateDay,
      ),
    ).toEqual(['interest'])
  })

  it('recusa cobrança sem encargos ou já dispensada', () => {
    expect(() => lateFeeWaiverFields(storedCharge(), both, lateDay)).toThrow(
      ChargeNothingToWaiveError,
    )
    expect(() =>
      lateFeeWaiverFields(
        storedCharge({ lateFeeRates: rates, waivers: { lateFee: true, interest: false } }),
        { waiveLateFee: true, waiveInterest: false },
        lateDay,
      ),
    ).toThrow(ChargeNothingToWaiveError)
  })

  it('recusa o que ainda está em zero: antes de vencer ou com taxa 0%', () => {
    const onDueDate = new Date('2026-11-05T00:00:00.000Z')
    expect(() =>
      lateFeeWaiverFields(storedCharge({ lateFeeRates: rates }), both, onDueDate),
    ).toThrow(ChargeNothingToWaiveError)
    const noInterest = storedCharge({ lateFeeRates: { lateFeeRate: 2, monthlyInterestRate: 0 } })
    expect(lateFeeWaiverFields(noInterest, both, lateDay)).toEqual(['lateFee'])
    expect(() =>
      lateFeeWaiverFields(noInterest, { waiveLateFee: false, waiveInterest: true }, lateDay),
    ).toThrow(ChargeNothingToWaiveError)
  })

  it.each(['PAID', 'CANCELED'] as const)('recusa cobrança %s', (storedStatus) => {
    expect(() =>
      lateFeeWaiverFields(storedCharge({ storedStatus, lateFeeRates: rates }), both, lateDay),
    ).toThrow(ChargeAlreadySettledError)
  })
})
