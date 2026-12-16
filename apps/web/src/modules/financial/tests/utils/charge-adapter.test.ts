import { describe, expect, it } from 'vitest'

import {
  buildCreateChargePayload,
  buildUpdateChargePayload,
  chargeToFormValues,
  isLockedCharge,
  mapChargeFromApi,
  mapChargeListItemFromApi,
  mapHistoryEventFromApi,
  mapStatusCountsFromApi,
} from '../../utils/charge-adapter'
import { apiCharge, apiListItem, auditEvent } from '../fixtures/charge'

const receipt = {
  id: 'receipt-1',
  name: 'comprovante.pdf',
  contentType: 'application/pdf',
  size: 2048,
  uploadedAt: '2026-10-05T12:00:00.000Z',
}

describe('charge-adapter', () => {
  it('maps a list item, keeping the derived overdue status', () => {
    expect(mapChargeListItemFromApi(apiListItem({ status: 'OVERDUE', type: 'PAYABLE' }))).toEqual({
      id: 'charge-1',
      tenantId: 'tenant',
      code: 'COB-2026-0001',
      contractId: 'contract-1',
      direction: 'payable',
      description: 'Aluguel outubro',
      payer: 'Mariana Souza',
      property: 'Studio Pinheiros',
      amount: 2800,
      dueDate: '2026-10-10',
      status: 'overdue',
      receipt: null,
      lateFees: null,
    })
  })

  it('keeps the receipt of a list item so the month card can offer it', () => {
    expect(mapChargeListItemFromApi(apiListItem({ receipt }))).toMatchObject({ receipt })
  })

  it('falls back to the description when a standalone charge has no payer', () => {
    const row = mapChargeListItemFromApi(
      apiListItem({ contractId: null, payerName: null, propertyTitle: null }),
    )
    expect(row).toMatchObject({ payer: 'Aluguel outubro', property: '', contractId: null })
  })

  it('maps an open charge without payment, cancellation or receipt', () => {
    expect(mapChargeFromApi(apiCharge())).toMatchObject({
      status: 'pending',
      competence: '2026-10',
      open: true,
      payment: null,
      cancellation: null,
      receipt: null,
    })
  })

  it('maps a paid charge with its payment and current receipt', () => {
    const charge = mapChargeFromApi(
      apiCharge({
        status: 'PAID',
        paidAt: '2026-10-08T00:00:00.000Z',
        paymentMethod: 'PIX',
        receipt,
      }),
    )
    expect(charge).toMatchObject({
      open: false,
      payment: { date: '2026-10-08', method: 'PIX' },
      receipt,
    })
  })

  it('maps a cancelled charge with date and reason', () => {
    const charge = mapChargeFromApi(
      apiCharge({
        status: 'CANCELED',
        cancelledAt: '2026-10-09T15:00:00.000Z',
        cancellationReason: 'Contrato rescindido',
      }),
    )
    expect(charge.open).toBe(false)
    expect(charge.cancellation).toEqual({
      date: '2026-10-09T15:00:00.000Z',
      reason: 'Contrato rescindido',
    })
  })

  it('maps status counts from the API keys', () => {
    expect(
      mapStatusCountsFromApi({
        ALL: 9,
        PENDING: 1,
        OVERDUE: 2,
        PAID: 3,
        SCHEDULED: 2,
        CANCELED: 1,
      }),
    ).toEqual({ all: 9, pending: 1, overdue: 2, paid: 3, scheduled: 2, cancelled: 1 })
  })

  it('maps a history event', () => {
    expect(
      mapHistoryEventFromApi(
        auditEvent({ action: 'PAYMENT_REVERSED', reason: 'Pix devolvido', receipt }),
      ),
    ).toEqual({
      id: 'event-1',
      action: 'PAYMENT_REVERSED',
      actorName: 'Ana Dona',
      date: '2026-10-01T12:00:00.000Z',
      reason: 'Pix devolvido',
      changedFields: [],
      receipt,
    })
  })

  it('builds the create payload with API enums and a trimmed description', () => {
    expect(
      buildCreateChargePayload({
        contract: null,
        description: '  Taxa extra  ',
        amount: 150,
        dueDate: '2026-11-05',
        direction: 'payable',
        status: 'scheduled',
      }),
    ).toEqual({
      description: 'Taxa extra',
      type: 'PAYABLE',
      amount: 150,
      dueDate: '2026-11-05',
      status: 'SCHEDULED',
    })
  })

  it('never sends a status when editing', () => {
    const row = mapChargeListItemFromApi(apiListItem())
    const payload = buildUpdateChargePayload(row, {
      contract: null,
      description: '',
      amount: 3000,
      dueDate: '2026-10-15',
      direction: 'receivable',
      status: 'scheduled',
    })
    expect(payload).toEqual({
      description: null,
      type: 'RECEIVABLE',
      amount: 3000,
      dueDate: '2026-10-15',
    })
  })

  it('leaves the due date out of the edit when the user did not change it', () => {
    const row = mapChargeListItemFromApi(apiListItem({ dueDate: '2019-03-10T00:00:00.000Z' }))
    expect(
      buildUpdateChargePayload(row, {
        contract: null,
        description: 'Aluguel antigo',
        amount: 3100,
        dueDate: row.dueDate,
        direction: 'receivable',
        status: 'pending',
      }),
    ).toEqual({ description: 'Aluguel antigo', type: 'RECEIVABLE', amount: 3100 })
  })

  it('only sends the description when editing a paid or cancelled charge', () => {
    for (const status of ['PAID', 'CANCELED'] as const) {
      const row = mapChargeListItemFromApi(apiListItem({ status }))
      expect(isLockedCharge(row)).toBe(true)
      expect(
        buildUpdateChargePayload(row, {
          contract: null,
          description: 'Nova descrição',
          amount: 1,
          dueDate: '2027-01-01',
          direction: 'payable',
          status: 'pending',
        }),
      ).toEqual({ description: 'Nova descrição' })
    }
  })

  it('treats pending, scheduled and overdue charges as open', () => {
    for (const status of ['pending', 'scheduled', 'overdue'] as const) {
      expect(isLockedCharge({ status })).toBe(false)
    }
  })

  it('links the charge to the chosen contract and omits a blank description', () => {
    expect(
      buildCreateChargePayload({
        contract: { id: 'contract-1', code: 'CTR-1', propertyTitle: 'Studio', tenantName: null },
        description: '   ',
        amount: 150,
        dueDate: '2026-11-05',
        direction: 'receivable',
        status: 'pending',
      }),
    ).toEqual({
      contractId: 'contract-1',
      type: 'RECEIVABLE',
      amount: 150,
      dueDate: '2026-11-05',
      status: 'PENDING',
    })
  })

  it('prefills the form from a charge or with empty defaults', () => {
    expect(chargeToFormValues(null)).toEqual({
      contract: null,
      description: '',
      amount: 0,
      dueDate: '',
      direction: 'receivable',
      status: 'pending',
    })
    expect(
      chargeToFormValues(mapChargeListItemFromApi(apiListItem({ status: 'SCHEDULED' }))),
    ).toEqual({
      contract: null,
      description: 'Aluguel outubro',
      amount: 2800,
      dueDate: '2026-10-10',
      direction: 'receivable',
      status: 'scheduled',
    })
  })
})
