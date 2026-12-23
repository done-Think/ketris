import { describe, expect, it } from 'vitest'

import {
  draftInvoices,
  invoicePeriod,
  suspensionCutoff,
  toPlatformInvoiceResponse,
} from '../../domain/platform-invoice'
import type { ChargedPlatformTenant } from '../../types/platform-tenant'

const createdAt = new Date('2026-10-01T00:00:00.000Z')

function tenant(id: string, total: number | null): ChargedPlatformTenant {
  return {
    id,
    name: `Conta ${id}`,
    slug: id,
    accountType: 'BROKER',
    status: 'ACTIVE',
    canceledAt: null,
    accessUntil: null,
    billingExempt: false,
    createdAt,
    monthlyCharge:
      total === null
        ? null
        : {
            usageUnit: 'PROPERTIES',
            usage: 32,
            includedUnits: 30,
            extraUnits: 2,
            basePrice: 99.99,
            extraAmount: total - 99.99,
            total,
          },
  }
}

describe('invoicePeriod', () => {
  it.each([
    ['2026-12-01T12:00:00.000Z', '2026-12-01', '2026-12-10'],
    ['2026-12-09T12:00:00.000Z', '2026-12-01', '2026-12-10'],
    ['2026-12-10T12:00:00.000Z', '2026-12-01', '2027-01-10'],
    ['2026-12-20T12:00:00.000Z', '2026-12-01', '2027-01-10'],
    ['2026-12-01T02:00:00.000Z', '2026-11-01', '2026-12-10'],
  ])('issued on %s belongs to month %s and is due on %s', (issuedAt, referenceMonth, dueDate) => {
    expect(invoicePeriod(new Date(issuedAt))).toEqual({
      referenceMonth: new Date(`${referenceMonth}T00:00:00.000Z`),
      dueDate: new Date(`${dueDate}T00:00:00.000Z`),
    })
  })
})

describe('draftInvoices', () => {
  it('copies the calculated monthly fee and skips the account without a plan', () => {
    const period = invoicePeriod(new Date('2026-12-01T12:00:00.000Z'))

    expect(draftInvoices([tenant('a', 119.97), tenant('b', null)], period)).toEqual([
      {
        tenantId: 'a',
        accountType: 'BROKER',
        ...period,
        usage: 32,
        includedUnits: 30,
        extraUnits: 2,
        basePrice: 99.99,
        extraAmount: 119.97 - 99.99,
        total: 119.97,
      },
    ])
  })
})

describe('suspensionCutoff', () => {
  it('suspends only what is overdue for more than 3 days in the São Paulo time zone', () => {
    expect(suspensionCutoff(new Date('2026-12-21T12:00:00.000Z'))).toEqual(
      new Date('2026-12-18T00:00:00.000Z'),
    )
    expect(suspensionCutoff(new Date('2026-12-21T02:00:00.000Z'))).toEqual(
      new Date('2026-12-17T00:00:00.000Z'),
    )
  })
})

describe('toPlatformInvoiceResponse', () => {
  const period = invoicePeriod(new Date('2026-12-01T12:00:00.000Z'))
  const [draft] = draftInvoices([tenant('a', 99.99)], period)
  const invoice = {
    ...draft,
    id: 'inv-1',
    status: 'OPEN' as const,
    paidAt: null,
    paidByName: null,
    createdAt,
  }

  it.each([
    ['2026-12-10T12:00:00.000Z', 'OPEN', false],
    ['2026-12-11T12:00:00.000Z', 'OPEN', true],
    ['2026-12-11T12:00:00.000Z', 'PAID', false],
  ] as const)('on %s, invoice %s is overdue = %s', (now, status, overdue) => {
    expect(toPlatformInvoiceResponse({ ...invoice, status }, new Date(now)).overdue).toBe(overdue)
  })
})
