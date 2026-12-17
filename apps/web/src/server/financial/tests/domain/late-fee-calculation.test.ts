import { describe, expect, it } from 'vitest'

import {
  calculateLateFees,
  lateDays,
  withoutWaivedFees,
} from '@shared/contracts/financial/late-fee-calculation'

const rent = { amount: 2500, dueDate: '2026-12-05', lateFeeRate: 2, monthlyInterestRate: 1 }

describe('calculateLateFees', () => {
  it('soma a multa uma vez e os juros proporcionais aos dias (exemplo do plano)', () => {
    expect(calculateLateFees({ ...rent, referenceDate: '2026-12-20' })).toEqual({
      daysLate: 15,
      lateFee: 50,
      interest: 12.5,
      total: 2562.5,
    })
  })

  it('não cobra nada no próprio dia do vencimento nem antes dele', () => {
    for (const referenceDate of ['2026-12-05', '2026-11-30'])
      expect(calculateLateFees({ ...rent, referenceDate })).toEqual({
        daysLate: 0,
        lateFee: 0,
        interest: 0,
        total: 2500,
      })
  })

  it('cobra a multa inteira já no dia seguinte ao vencimento', () => {
    expect(calculateLateFees({ ...rent, referenceDate: '2026-12-06' })).toEqual({
      daysLate: 1,
      lateFee: 50,
      interest: 0.83,
      total: 2550.83,
    })
  })

  it('conta os dias pela data do calendário, mesmo com horário no texto', () => {
    expect(lateDays('2026-12-05T00:00:00.000Z', '2026-12-20T23:59:59.000Z')).toBe(15)
    expect(lateDays('2027-02-28', '2027-03-01')).toBe(1)
  })

  it('arredonda o centavo para cima a partir de meio centavo', () => {
    expect(
      calculateLateFees({
        amount: 1,
        dueDate: '2026-12-05',
        referenceDate: '2026-12-06',
        lateFeeRate: 0.5,
        monthlyInterestRate: 0,
      }).lateFee,
    ).toBe(0.01)
    expect(
      calculateLateFees({
        amount: 10.05,
        dueDate: '2026-12-05',
        referenceDate: '2026-12-06',
        lateFeeRate: 2.5,
        monthlyInterestRate: 0,
      }).lateFee,
    ).toBe(0.25)
  })

  it('não perde centavos com valor alto e atraso longo', () => {
    expect(
      calculateLateFees({
        amount: 9999999999.99,
        dueDate: '2016-12-05',
        referenceDate: '2026-12-02',
        lateFeeRate: 20,
        monthlyInterestRate: 10,
      }),
    ).toEqual({
      daysLate: 3649,
      lateFee: 2000000000,
      interest: 121633333333.21,
      total: 133633333333.2,
    })
  })

  it('com 0% e 0% devolve o valor original', () => {
    expect(
      calculateLateFees({
        ...rent,
        referenceDate: '2027-03-01',
        lateFeeRate: 0,
        monthlyInterestRate: 0,
      }),
    ).toMatchObject({ lateFee: 0, interest: 0, total: 2500 })
  })
})

describe('withoutWaivedFees', () => {
  const fees = calculateLateFees({ ...rent, referenceDate: '2026-12-20' })

  it('zera a parte dispensada e refaz o total em centavos', () => {
    expect(withoutWaivedFees(fees, 2500, { lateFee: true, interest: false })).toEqual({
      daysLate: 15,
      lateFee: 0,
      interest: 12.5,
      total: 2512.5,
    })
    expect(withoutWaivedFees(fees, 2500, { lateFee: true, interest: true }).total).toBe(2500)
  })

  it('sem dispensa mantém o cálculo', () => {
    expect(withoutWaivedFees(fees, 2500, { lateFee: false, interest: false })).toEqual(fees)
  })
})
