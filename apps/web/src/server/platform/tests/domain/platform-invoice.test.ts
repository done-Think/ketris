import { describe, expect, it } from 'vitest'

import { suspensionCutoff, toPlatformInvoiceResponse } from '../../domain/platform-invoice'
import type { PlatformInvoice } from '../../types/platform-invoice'

const createdAt = new Date('2026-10-01T00:00:00.000Z')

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
  const invoice: PlatformInvoice = {
    id: 'inv-1',
    tenantId: 'a',
    accountType: 'BROKER',
    referenceMonth: new Date('2026-12-01T00:00:00.000Z'),
    dueDate: new Date('2026-12-10T00:00:00.000Z'),
    usage: 32,
    includedUnits: 30,
    extraUnits: 2,
    basePrice: 99.99,
    extraAmount: 0,
    total: 99.99,
    status: 'OPEN',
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
