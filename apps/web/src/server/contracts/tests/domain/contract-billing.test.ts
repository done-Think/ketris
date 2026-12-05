import { describe, expect, it } from 'vitest'
import { computeFirstDueDate } from '../../domain/contract-billing'

const day = (year: number, month: number, date: number) => new Date(Date.UTC(year, month - 1, date))

describe('computeFirstDueDate', () => {
  const startedLongAgo = day(2020, 1, 1)

  it('vence no mesmo mês quando o contrato é assinado no próprio dia do vencimento', () => {
    expect(computeFirstDueDate(16, startedLongAgo, new Date('2026-11-16T13:00:00Z'))).toEqual(
      day(2026, 11, 16),
    )
  })

  it('vence no mesmo dia mesmo assinado no fim da noite em São Paulo', () => {
    expect(computeFirstDueDate(16, startedLongAgo, new Date('2026-11-17T02:30:00Z'))).toEqual(
      day(2026, 11, 16),
    )
  })

  it('usa a data de São Paulo, não a do servidor, na virada do mês', () => {
    expect(computeFirstDueDate(30, startedLongAgo, new Date('2026-12-01T01:00:00Z'))).toEqual(
      day(2026, 11, 30),
    )
  })

  it('vai para o mês seguinte quando o dia do vencimento já passou', () => {
    expect(computeFirstDueDate(10, startedLongAgo, new Date('2026-11-20T15:00:00Z'))).toEqual(
      day(2026, 12, 10),
    )
  })

  it('vira o ano quando o vencimento de dezembro já passou', () => {
    expect(computeFirstDueDate(5, startedLongAgo, new Date('2026-12-20T15:00:00Z'))).toEqual(
      day(2027, 1, 5),
    )
  })

  it('limita dueDay=31 ao último dia de fevereiro', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2027-02-10T15:00:00Z'))).toEqual(
      day(2027, 2, 28),
    )
  })

  it('limita dueDay=31 ao dia 29 em ano bissexto', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2028-02-10T15:00:00Z'))).toEqual(
      day(2028, 2, 29),
    )
  })

  it('limita ao último dia do mês seguinte quando o mês atual já passou do vencimento', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2027-01-31T23:00:00Z'))).toEqual(
      day(2027, 1, 31),
    )
    expect(computeFirstDueDate(30, startedLongAgo, new Date('2027-01-31T15:00:00Z'))).toEqual(
      day(2027, 2, 28),
    )
  })

  it('não cobra antes do início da locação', () => {
    expect(computeFirstDueDate(10, day(2027, 1, 1), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 1, 10),
    )
  })

  it('vence no próprio dia de início quando ele coincide com o vencimento', () => {
    expect(computeFirstDueDate(10, day(2027, 1, 10), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 1, 10),
    )
  })

  it('vai ao mês seguinte ao início quando o início é depois do dia do vencimento', () => {
    expect(computeFirstDueDate(5, day(2027, 1, 20), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 2, 5),
    )
  })

  it('devolve a data à meia-noite UTC, como as cobranças manuais', () => {
    const dueDate = computeFirstDueDate(16, startedLongAgo, new Date('2026-11-16T13:00:00Z'))
    expect(dueDate.toISOString()).toBe('2026-11-16T00:00:00.000Z')
  })
})
