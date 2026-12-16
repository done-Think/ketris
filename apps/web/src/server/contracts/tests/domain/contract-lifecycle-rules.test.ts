import { describe, expect, it } from 'vitest'
import { computeRenewalDueDates } from '../../domain/contract-billing'
import {
  assertAmendable,
  assertRenewable,
  assertTerminable,
  computeTerminationPenalty,
  currentExpiryNoticeDays,
} from '../../domain/contract-lifecycle-rules'

const day = (value: string) => new Date(`${value}T00:00:00.000Z`)
const active = {
  status: 'ACTIVE' as const,
  amount: 1000,
  startDate: day('2031-01-01'),
  endDate: day('2032-01-01'),
  guaranteeType: 'DEPOSIT' as const,
  notes: null,
}

describe('expiration notices', () => {
  it.each([
    ['2032-01-01', '2031-09-01', null],
    ['2032-01-01', '2031-10-03', 90],
    ['2032-01-01', '2031-11-02', 60],
    ['2032-01-01', '2031-12-02', 30],
    ['2032-01-01', '2032-01-01', 30],
    ['2032-01-01', '2032-01-02', null],
  ])('contract ending on %s, today %s: %s-day notice', (end, today, expected) => {
    expect(currentExpiryNoticeDays(day(end), day(today))).toBe(expected)
  })
})

describe('renewal', () => {
  it('requires an active contract and an end date after the current one', () => {
    expect(() => assertRenewable(active, { endDate: day('2033-01-01') })).not.toThrow()
    expect(() => assertRenewable(active, { endDate: day('2032-01-01') })).toThrow(
      'O novo término deve ser posterior ao atual.',
    )
    expect(() =>
      assertRenewable({ ...active, status: 'CLOSED' }, { endDate: day('2033-01-01') }),
    ).toThrow('Só é possível renovar, aditivar ou rescindir um contrato ativo.')
  })

  it('creates one due date per month after the last charged one, until the new end date', () => {
    const dates = computeRenewalDueDates(5, day('2031-12-05'), day('2032-04-01'))
    expect(dates.map((date) => date.toISOString().slice(0, 10))).toEqual([
      '2032-01-05',
      '2032-02-05',
      '2032-03-05',
    ])
  })

  it('keeps the last day of the month when the due day does not exist', () => {
    const dates = computeRenewalDueDates(31, day('2032-01-31'), day('2032-03-31'))
    expect(dates.map((date) => date.toISOString().slice(0, 10))).toEqual([
      '2032-02-29',
      '2032-03-31',
    ])
  })
})

describe('amendment', () => {
  const amendment = {
    amount: null,
    effectiveFrom: null,
    guaranteeType: null,
    notes: null,
    documentId: null,
    reason: 'Troca de garantia',
  }

  it('refuses an amendment that changes nothing', () => {
    expect(() => assertAmendable(active, { ...amendment, amount: 1000 })).toThrow(
      'O aditivo não altera nenhum dado do contrato.',
    )
  })

  it('requires the new amount effective date to be within the contract period', () => {
    expect(() => assertAmendable(active, { ...amendment, amount: 1200 })).toThrow(
      'Informe a partir de quando o novo valor vale.',
    )
    expect(() =>
      assertAmendable(active, { ...amendment, amount: 1200, effectiveFrom: day('2033-01-01') }),
    ).toThrow('A vigência do aditivo deve estar dentro do período do contrato.')
    expect(() =>
      assertAmendable(active, { ...amendment, amount: 1200, effectiveFrom: day('2031-06-01') }),
    ).not.toThrow()
  })

  it('accepts changing only the guarantee', () => {
    expect(() =>
      assertAmendable(active, { ...amendment, guaranteeType: 'GUARANTOR' }),
    ).not.toThrow()
  })
})

describe('termination', () => {
  const base = {
    amount: 1750.75,
    penaltyMonths: 3,
    startDate: day('2031-01-01'),
    endDate: day('2032-01-01'),
  }

  it('prorates the penalty to the remaining time (Lei do Inquilinato, art. 4º)', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2031-07-01') })).toBe(2647.71)
  })

  it('charges the full penalty when moving out on the first day', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2031-01-01') })).toBe(5252.25)
  })

  it('does not charge a penalty when moving out on the end date or later', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2032-01-01') })).toBe(0)
    expect(computeTerminationPenalty({ ...base, exitDate: day('2032-03-01') })).toBe(0)
  })

  it('respects the number of rents of the agreed penalty', () => {
    expect(
      computeTerminationPenalty({
        amount: 1000,
        penaltyMonths: 2,
        startDate: day('2031-01-01'),
        endDate: day('2031-01-11'),
        exitDate: day('2031-01-06'),
      }),
    ).toBe(1000)
  })

  it('does not accept a move-out before the start or on a contract that is not active', () => {
    expect(() => assertTerminable(active, { exitDate: day('2030-12-31') })).toThrow(
      'A data de saída não pode ser anterior ao início.',
    )
    expect(() =>
      assertTerminable({ ...active, status: 'CANCELED' }, { exitDate: day('2031-06-01') }),
    ).toThrow('Só é possível renovar, aditivar ou rescindir um contrato ativo.')
  })
})
