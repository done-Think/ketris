import { describe, expect, it } from 'vitest'

import type { ApiPlatformInvoice } from '../../types/platform-invoice'
import { invoiceState } from '../../utils/platform-invoice'

const invoice = (status: ApiPlatformInvoice['status'], overdue: boolean): ApiPlatformInvoice => ({
  id: 'inv-1',
  tenantId: 'tenant-1',
  referenceMonth: '2026-11-01T00:00:00.000Z',
  dueDate: '2026-11-10T00:00:00.000Z',
  accountType: 'BROKER',
  usage: 1,
  includedUnits: 10,
  extraUnits: 0,
  basePrice: 99.99,
  extraAmount: 0,
  total: 99.99,
  status,
  overdue,
  paidAt: status === 'PAID' ? '2026-11-12T12:00:00.000Z' : null,
  paidByName: status === 'PAID' ? 'Ana Admin' : null,
  createdAt: '2026-11-01T12:00:00.000Z',
})

describe('invoiceState', () => {
  it('mostra a fatura paga como paga, mesmo que a API marque atraso', () => {
    expect(invoiceState(invoice('PAID', true))).toBe('PAID')
  })

  it('mostra a fatura em aberto e vencida como vencida', () => {
    expect(invoiceState(invoice('OPEN', true))).toBe('OVERDUE')
  })

  it('mostra a fatura em aberto dentro do prazo como em aberto', () => {
    expect(invoiceState(invoice('OPEN', false))).toBe('OPEN')
  })
})
