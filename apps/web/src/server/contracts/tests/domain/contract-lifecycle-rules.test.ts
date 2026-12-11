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

describe('avisos de vencimento', () => {
  it.each([
    ['2032-01-01', '2031-09-01', null],
    ['2032-01-01', '2031-10-03', 90],
    ['2032-01-01', '2031-11-02', 60],
    ['2032-01-01', '2031-12-02', 30],
    ['2032-01-01', '2032-01-01', 30],
    ['2032-01-01', '2032-01-02', null],
  ])('contrato que termina em %s, hoje %s: aviso de %s dias', (end, today, expected) => {
    expect(currentExpiryNoticeDays(day(end), day(today))).toBe(expected)
  })
})

describe('renovação', () => {
  it('exige contrato ativo e término posterior ao atual', () => {
    expect(() => assertRenewable(active, { endDate: day('2033-01-01') })).not.toThrow()
    expect(() => assertRenewable(active, { endDate: day('2032-01-01') })).toThrow(
      'O novo término deve ser posterior ao atual.',
    )
    expect(() =>
      assertRenewable({ ...active, status: 'CLOSED' }, { endDate: day('2033-01-01') }),
    ).toThrow('Só é possível renovar, aditivar ou rescindir um contrato ativo.')
  })

  it('cria um vencimento por mês depois do último já cobrado, até o novo término', () => {
    const dates = computeRenewalDueDates(5, day('2031-12-05'), day('2032-04-01'))
    expect(dates.map((date) => date.toISOString().slice(0, 10))).toEqual([
      '2032-01-05',
      '2032-02-05',
      '2032-03-05',
    ])
  })

  it('mantém o último dia do mês quando o dia de vencimento não existe', () => {
    const dates = computeRenewalDueDates(31, day('2032-01-31'), day('2032-03-31'))
    expect(dates.map((date) => date.toISOString().slice(0, 10))).toEqual([
      '2032-02-29',
      '2032-03-31',
    ])
  })
})

describe('aditivo', () => {
  const amendment = {
    amount: null,
    effectiveFrom: null,
    guaranteeType: null,
    notes: null,
    documentId: null,
    reason: 'Troca de garantia',
  }

  it('recusa aditivo que não muda nada', () => {
    expect(() => assertAmendable(active, { ...amendment, amount: 1000 })).toThrow(
      'O aditivo não altera nenhum dado do contrato.',
    )
  })

  it('exige a vigência do novo valor dentro do período do contrato', () => {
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

  it('aceita trocar só a garantia', () => {
    expect(() =>
      assertAmendable(active, { ...amendment, guaranteeType: 'GUARANTOR' }),
    ).not.toThrow()
  })
})

describe('distrato', () => {
  const base = {
    amount: 1750.75,
    penaltyMonths: 3,
    startDate: day('2031-01-01'),
    endDate: day('2032-01-01'),
  }

  it('proporcionaliza a multa ao tempo que falta (Lei do Inquilinato, art. 4º)', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2031-07-01') })).toBe(2647.71)
  })

  it('cobra a multa inteira ao sair no primeiro dia', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2031-01-01') })).toBe(5252.25)
  })

  it('não cobra multa ao sair no término ou depois dele', () => {
    expect(computeTerminationPenalty({ ...base, exitDate: day('2032-01-01') })).toBe(0)
    expect(computeTerminationPenalty({ ...base, exitDate: day('2032-03-01') })).toBe(0)
  })

  it('respeita o número de aluguéis da multa pactuada', () => {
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

  it('não aceita saída antes do início nem em contrato que não está ativo', () => {
    expect(() => assertTerminable(active, { exitDate: day('2030-12-31') })).toThrow(
      'A data de saída não pode ser anterior ao início.',
    )
    expect(() =>
      assertTerminable({ ...active, status: 'CANCELED' }, { exitDate: day('2031-06-01') }),
    ).toThrow('Só é possível renovar, aditivar ou rescindir um contrato ativo.')
  })
})
