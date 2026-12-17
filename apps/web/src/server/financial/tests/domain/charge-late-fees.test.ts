import { describe, expect, it } from 'vitest'

import {
  chargeLateFees,
  chargePaidAmounts,
  resolveChargeLateFeeRates,
  withChargeState,
} from '../../domain/charge-late-fees'
import { storedCharge } from '../fixtures/charge'

const rates = { lateFeeRate: 2, monthlyInterestRate: 1 }
const today = new Date('2026-12-20T00:00:00.000Z')
const overdue = storedCharge({
  contractId: 'contract-1',
  dueDate: new Date('2026-12-05T00:00:00.000Z'),
  lateFeeRates: rates,
})

describe('resolveChargeLateFeeRates', () => {
  const contractRates = { lateFeeRate: null, monthlyInterestRate: null }

  it('usa as taxas do contrato antes do padrão da conta', () => {
    expect(
      resolveChargeLateFeeRates({
        type: 'RECEIVABLE',
        contractRates: { lateFeeRate: 10, monthlyInterestRate: 0 },
        defaults: rates,
      }),
    ).toEqual({ lateFeeRate: 10, monthlyInterestRate: 0 })
  })

  it('contrato sem taxas segue o padrão, e sem padrão fica em 0', () => {
    expect(
      resolveChargeLateFeeRates({ type: 'RECEIVABLE', contractRates, defaults: rates }),
    ).toEqual(rates)
    expect(
      resolveChargeLateFeeRates({ type: 'RECEIVABLE', contractRates, defaults: null }),
    ).toEqual({
      lateFeeRate: 0,
      monthlyInterestRate: 0,
    })
  })

  it('cobrança avulsa e conta a pagar não têm encargos', () => {
    expect(
      resolveChargeLateFeeRates({ type: 'RECEIVABLE', contractRates: null, defaults: rates }),
    ).toBeNull()
    expect(
      resolveChargeLateFeeRates({ type: 'PAYABLE', contractRates, defaults: rates }),
    ).toBeNull()
  })
})

describe('chargeLateFees', () => {
  it('calcula a cobrança em aberto para hoje', () => {
    expect(chargeLateFees(overdue, today)).toEqual({
      ...rates,
      daysLate: 15,
      lateFee: 50,
      interest: 12.5,
      total: 2562.5,
      lateFeeWaived: false,
      interestWaived: false,
    })
  })

  it('tira do total o que foi dispensado', () => {
    const waived = storedCharge({ ...overdue, waivers: { lateFee: true, interest: false } })

    expect(chargeLateFees(waived, today)).toMatchObject({
      lateFee: 0,
      interest: 12.5,
      total: 2512.5,
      lateFeeWaived: true,
      interestWaived: false,
    })
  })

  it('mostra o que foi gravado na baixa, não o cálculo de hoje', () => {
    const paid = storedCharge({
      ...overdue,
      storedStatus: 'PAID',
      paidAt: new Date('2026-12-10T00:00:00.000Z'),
      paidAmounts: {
        paidAmount: 2554.17,
        lateFeeAmount: 50,
        interestAmount: 4.17,
        lateFeeRate: 2,
        monthlyInterestRate: 1,
      },
      lateFeeRates: { lateFeeRate: 10, monthlyInterestRate: 5 },
    })

    expect(chargeLateFees(paid, today)).toEqual({
      lateFeeRate: 2,
      monthlyInterestRate: 1,
      daysLate: 5,
      lateFee: 50,
      interest: 4.17,
      total: 2554.17,
      lateFeeWaived: false,
      interestWaived: false,
    })
  })

  it('não inventa encargos para baixa antiga, cancelada ou cobrança sem taxas', () => {
    expect(
      chargeLateFees({ ...overdue, storedStatus: 'PAID', paidAt: today, paidAmounts: null }, today),
    ).toBeNull()
    expect(chargeLateFees({ ...overdue, storedStatus: 'CANCELED' }, today)).toBeNull()
    expect(chargeLateFees({ ...overdue, lateFeeRates: null }, today)).toBeNull()
  })

  it('junta o status efetivo e os encargos', () => {
    expect(withChargeState(overdue, today)).toMatchObject({
      status: 'OVERDUE',
      lateFees: { total: 2562.5 },
    })
  })
})

describe('chargePaidAmounts', () => {
  it('calcula pela data do pagamento', () => {
    expect(chargePaidAmounts(overdue, new Date('2026-12-10T00:00:00.000Z'))).toEqual({
      ...rates,
      paidAmount: 2554.17,
      lateFeeAmount: 50,
      interestAmount: 4.17,
    })
  })

  it('pagamento em dia grava o valor original e encargos zerados', () => {
    expect(chargePaidAmounts(overdue, new Date('2026-12-05T00:00:00.000Z'))).toEqual({
      ...rates,
      paidAmount: 2500,
      lateFeeAmount: 0,
      interestAmount: 0,
    })
  })

  it('a baixa de cobrança com dispensa grava sem o que foi dispensado', () => {
    const waived = storedCharge({ ...overdue, waivers: { lateFee: false, interest: true } })

    expect(chargePaidAmounts(waived, today)).toEqual({
      ...rates,
      paidAmount: 2550,
      lateFeeAmount: 50,
      interestAmount: 0,
    })
  })

  it('sem taxas não grava nada', () => {
    expect(chargePaidAmounts({ ...overdue, lateFeeRates: null }, today)).toBeNull()
  })
})
