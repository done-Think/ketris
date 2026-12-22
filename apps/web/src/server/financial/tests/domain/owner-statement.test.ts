import { describe, expect, it } from 'vitest'

import { buildOwnerStatement } from '../../domain/owner-statement'
import type { OwnerStatementContract } from '../../types/owner-statement'
import { storedCharge } from '../fixtures/charge'

const november = { year: 2026, month: 10 }
const today = new Date('2026-11-20T00:00:00.000Z')

function contract(overrides: Partial<OwnerStatementContract> = {}): OwnerStatementContract {
  return {
    id: 'contract-a',
    code: 'CTR-A',
    agencyName: 'Imobiliária Parceira',
    propertyId: 'property-a',
    propertyTitle: 'Apartamento Centro',
    propertyAddress: 'Rua A, Centro, São Paulo',
    ...overrides,
  }
}

const paid = (overrides: Parameters<typeof storedCharge>[0] = {}) =>
  storedCharge({
    contractId: 'contract-a',
    contractCode: 'CTR-A',
    propertyId: 'property-a',
    storedStatus: 'PAID',
    amount: 3000,
    dueDate: new Date('2026-11-10T00:00:00.000Z'),
    paidAt: new Date('2026-11-10T00:00:00.000Z'),
    ...overrides,
  })

describe('buildOwnerStatement', () => {
  it('splits two properties and adds up the total', () => {
    const statement = buildOwnerStatement(
      {
        contracts: [
          contract(),
          contract({
            id: 'contract-b',
            code: 'CTR-B',
            propertyId: 'property-b',
            propertyTitle: 'Casa Jardim',
          }),
        ],
        charges: [
          paid({ id: 'a1', amount: 3000.1 }),
          paid({
            id: 'b1',
            contractId: 'contract-b',
            contractCode: 'CTR-B',
            propertyId: 'property-b',
            amount: 1999.2,
          }),
        ],
      },
      november,
      today,
    )

    expect(statement.properties.map((property) => property.propertyTitle)).toEqual([
      'Apartamento Centro',
      'Casa Jardim',
    ])
    expect(statement.properties.map((property) => property.totals.received)).toEqual([
      3000.1, 1999.2,
    ])
    expect(statement.totals).toEqual({ rent: 4999.3, lateFees: 0, received: 4999.3, open: 0 })
  })

  it('takes the late fee and interest received from the amounts stored at payment', () => {
    const statement = buildOwnerStatement(
      {
        contracts: [contract()],
        charges: [
          paid({
            paidAt: new Date('2026-11-15T00:00:00.000Z'),
            paidAmounts: {
              lateFeeRate: 2,
              monthlyInterestRate: 1,
              paidAmount: 3065,
              lateFeeAmount: 60,
              interestAmount: 5,
            },
          }),
        ],
      },
      november,
      today,
    )

    expect(statement.properties[0].received[0]).toMatchObject({
      rent: 3000,
      lateFees: 65,
      received: 3065,
    })
    expect(statement.totals).toEqual({ rent: 3000, lateFees: 65, received: 3065, open: 0 })
  })

  it('counts an old payment without stored amounts as the rent only', () => {
    const statement = buildOwnerStatement(
      { contracts: [contract()], charges: [paid({ paidAmounts: null })] },
      november,
      today,
    )

    expect(statement.properties[0].received[0]).toMatchObject({
      rent: 3000,
      lateFees: 0,
      received: 3000,
    })
  })

  it('lists the open charges of the month with their status today', () => {
    const statement = buildOwnerStatement(
      {
        contracts: [contract()],
        charges: [
          paid({ id: 'late', storedStatus: 'PENDING', paidAt: null }),
          paid({
            id: 'next',
            storedStatus: 'PENDING',
            paidAt: null,
            dueDate: new Date('2026-11-25T00:00:00.000Z'),
          }),
        ],
      },
      november,
      today,
    )

    expect(statement.properties[0].open.map((charge) => [charge.chargeId, charge.status])).toEqual([
      ['late', 'OVERDUE'],
      ['next', 'PENDING'],
    ])
    expect(statement.totals).toEqual({ rent: 0, lateFees: 0, received: 0, open: 6000 })
  })

  it('keeps a property with an active contract and no movement, with zero totals', () => {
    const statement = buildOwnerStatement({ contracts: [contract()], charges: [] }, november, today)

    expect(statement.properties).toEqual([
      expect.objectContaining({
        propertyId: 'property-a',
        received: [],
        open: [],
        totals: { rent: 0, lateFees: 0, received: 0, open: 0 },
      }),
    ])
  })

  it('joins two contracts of the same property in one block', () => {
    const statement = buildOwnerStatement(
      {
        contracts: [contract(), contract({ id: 'contract-new', code: 'CTR-NEW' })],
        charges: [
          paid({ id: 'old' }),
          paid({ id: 'new', contractId: 'contract-new', contractCode: 'CTR-NEW', amount: 3200 }),
        ],
      },
      november,
      today,
    )

    expect(statement.properties).toHaveLength(1)
    expect(statement.properties[0].contracts).toEqual([
      { id: 'contract-a', code: 'CTR-A' },
      { id: 'contract-new', code: 'CTR-NEW' },
    ])
    expect(statement.properties[0].totals.received).toBe(6200)
  })

  it('ignores a charge whose property is not in the statement', () => {
    const statement = buildOwnerStatement(
      { contracts: [contract()], charges: [paid({ propertyId: 'someone-else' })] },
      november,
      today,
    )

    expect(statement.totals.received).toBe(0)
  })
})
