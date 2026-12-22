import { describe, expect, it } from 'vitest'

import { buildOwnerIncomeReport } from '../../domain/owner-income-report'
import { buildOwnerStatement } from '../../domain/owner-statement'
import type { StoredCharge } from '../../types/charge-entity'
import type { OwnerIncomeReportContract } from '../../types/owner-income-report'
import { storedCharge } from '../fixtures/charge'

function contract(overrides: Partial<OwnerIncomeReportContract> = {}): OwnerIncomeReportContract {
  return {
    id: 'contract-a',
    code: 'CTR-A',
    agencyName: 'Imobiliária Parceira',
    propertyId: 'property-a',
    propertyTitle: 'Casa Jardim',
    propertyAddress: 'Rua A, Centro, São Paulo',
    renters: [{ name: 'Lia', maskedDocument: '***.***.***-11' }],
    ...overrides,
  }
}

const paid = (id: string, paidAt: string, overrides: Partial<StoredCharge> = {}) =>
  storedCharge({
    id,
    contractId: 'contract-a',
    contractCode: 'CTR-A',
    propertyId: 'property-a',
    storedStatus: 'PAID',
    amount: 3000,
    paidAt: new Date(`${paidAt}T00:00:00.000Z`),
    ...overrides,
  })

const lateFees = {
  lateFeeRate: 2,
  monthlyInterestRate: 1,
  paidAmount: 3065.37,
  lateFeeAmount: 60,
  interestAmount: 5.37,
}

describe('buildOwnerIncomeReport', () => {
  it('puts each payment in the month it was paid, with the late fees received', () => {
    const report = buildOwnerIncomeReport(
      {
        ownerName: 'Paula',
        contracts: [contract()],
        charges: [
          paid('jan', '2026-01-31'),
          paid('feb', '2026-03-02', { paidAmounts: lateFees }),
          paid('dec', '2026-12-10'),
        ],
      },
      2026,
    )

    expect(report.properties).toHaveLength(1)
    expect(report.properties[0].contracts[0]).toEqual({
      contractId: 'contract-a',
      contractCode: 'CTR-A',
      renters: [{ name: 'Lia', maskedDocument: '***.***.***-11' }],
      months: [3000, 0, 3065.37, 0, 0, 0, 0, 0, 0, 0, 0, 3000],
      total: 9065.37,
    })
    expect(report.total).toBe(9065.37)
    expect(report.administrationFees).toBe(0)
    expect(report.ownerName).toBe('Paula')
  })

  it('groups the contracts of a property and sorts the properties by title', () => {
    const report = buildOwnerIncomeReport(
      {
        ownerName: 'Paula',
        contracts: [
          contract(),
          contract({ id: 'contract-b', code: 'CTR-B', renters: [] }),
          contract({ id: 'contract-c', code: 'CTR-C', propertyId: 'p-b', propertyTitle: 'Apto' }),
        ],
        charges: [
          paid('a', '2026-05-10', { amount: 1000.1 }),
          paid('b', '2026-05-12', { contractId: 'contract-b', amount: 999.9 }),
          paid('c', '2026-06-12', { contractId: 'contract-c', amount: 500 }),
        ],
      },
      2026,
    )

    expect(report.properties.map((property) => property.propertyTitle)).toEqual([
      'Apto',
      'Casa Jardim',
    ])
    expect(report.properties[1].contracts.map((line) => line.contractCode)).toEqual([
      'CTR-A',
      'CTR-B',
    ])
    expect(report.properties[1].months[4]).toBe(2000)
    expect(report.months.slice(4, 6)).toEqual([2000, 500])
    expect(report.total).toBe(2500)
  })

  it('ignores charges not paid in the year and contracts without income', () => {
    const report = buildOwnerIncomeReport(
      {
        ownerName: 'Paula',
        contracts: [contract(), contract({ id: 'contract-b', code: 'CTR-B' })],
        charges: [
          paid('last-year', '2025-12-31'),
          storedCharge({ id: 'open', contractId: 'contract-a', storedStatus: 'PENDING' }),
          paid('other', '2026-02-01', { contractId: 'someone-else' }),
        ],
      },
      2026,
    )

    expect(report).toEqual({
      year: 2026,
      ownerName: 'Paula',
      properties: [],
      months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      total: 0,
      administrationFees: 0,
    })
  })

  it('adds up to the received total of the twelve monthly statements', () => {
    const contracts = [contract(), contract({ id: 'contract-b', code: 'CTR-B', propertyId: 'b' })]
    const charges = Array.from({ length: 30 }, (_, index) =>
      paid(`c${index}`, `2026-${String((index % 12) + 1).padStart(2, '0')}-15`, {
        contractId: index % 2 ? 'contract-b' : 'contract-a',
        propertyId: index % 2 ? 'b' : 'property-a',
        amount: 1234.56 + index * 0.07,
        paidAmounts: index % 3 ? null : { ...lateFees, paidAmount: 1300.01 + index * 0.11 },
      }),
    )

    const report = buildOwnerIncomeReport({ ownerName: 'Paula', contracts, charges }, 2026)
    const statementsCents = Array.from({ length: 12 }, (_, month) =>
      buildOwnerStatement(
        {
          contracts,
          charges: charges.filter((charge) => charge.paidAt?.getUTCMonth() === month),
        },
        { year: 2026, month },
        new Date('2026-12-31T00:00:00.000Z'),
      ),
    ).map((statement) => Math.round(statement.totals.received * 100))

    expect(report.months.map((value) => Math.round(value * 100))).toEqual(statementsCents)
    expect(Math.round(report.total * 100)).toBe(statementsCents.reduce((a, b) => a + b, 0))
  })
})
