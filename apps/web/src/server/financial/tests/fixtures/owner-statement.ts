import type { OwnerStatement, OwnerStatementProperty } from '../../types/owner-statement'

export function ownerStatementProperty(
  overrides: Partial<OwnerStatementProperty> = {},
): OwnerStatementProperty {
  return {
    propertyId: 'property-a',
    propertyTitle: 'Apartamento; "Centro"',
    propertyAddress: 'Rua A, Centro, São Paulo',
    agencyName: 'Imobiliária Parceira',
    contracts: [{ id: 'contract-a', code: 'CTR-A' }],
    received: [
      {
        chargeId: 'charge-1',
        code: 'COB-2026-0001',
        contractCode: 'CTR-A',
        dueDate: new Date('2026-12-10T00:00:00.000Z'),
        paidAt: new Date('2026-12-14T00:00:00.000Z'),
        rent: 4850.75,
        lateFees: 102.94,
        received: 4953.69,
      },
    ],
    open: [
      {
        chargeId: 'charge-2',
        code: 'COB-2026-0002',
        contractCode: 'CTR-A',
        dueDate: new Date('2026-12-28T00:00:00.000Z'),
        amount: 3200.4,
        status: 'OVERDUE',
      },
    ],
    totals: { rent: 4850.75, lateFees: 102.94, received: 4953.69, open: 3200.4 },
    ...overrides,
  }
}

export function ownerStatement(properties = [ownerStatementProperty()]): OwnerStatement {
  return {
    month: { year: 2026, month: 11 },
    properties,
    totals: properties.reduce(
      (sum, property) => ({
        rent: sum.rent + property.totals.rent,
        lateFees: sum.lateFees + property.totals.lateFees,
        received: sum.received + property.totals.received,
        open: sum.open + property.totals.open,
      }),
      { rent: 0, lateFees: 0, received: 0, open: 0 },
    ),
  }
}
