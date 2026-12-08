import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  chargeReasonRequestSchema,
  createChargeRequestSchema,
  registerChargePaymentRequestSchema,
  updateChargeRequestSchema,
} from '../../schemas/charge-input.schema'
import { initChargeReceiptUploadRequestSchema } from '../../schemas/charge-receipt.schema'

describe('schemas de entrada do financeiro', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T15:00:00.000Z') })
  })

  afterEach(() => vi.useRealTimers())

  it('a edição não aceita status nem campos desconhecidos', () => {
    expect(updateChargeRequestSchema.safeParse({ status: 'PAID' }).success).toBe(false)
    expect(updateChargeRequestSchema.safeParse({ amount: 10 }).success).toBe(true)
  })

  it('a criação só aceita pendente ou agendada e exige descrição sem contrato', () => {
    const base = { type: 'RECEIVABLE', amount: 10, dueDate: '2026-11-01' }
    expect(
      createChargeRequestSchema.safeParse({ ...base, status: 'PAID', description: 'x' }).success,
    ).toBe(false)
    expect(createChargeRequestSchema.safeParse({ ...base, status: 'PENDING' }).success).toBe(false)
    expect(
      createChargeRequestSchema.safeParse({ ...base, status: 'SCHEDULED', description: 'x' })
        .success,
    ).toBe(true)
  })

  describe('datas e valores estritos', () => {
    const charge = { type: 'PAYABLE', amount: 10, dueDate: '2026-11-01', status: 'PENDING' }
    const valid = { ...charge, description: 'Conta de luz' }

    afterEach(() => vi.useRealTimers())

    it.each([null, 0, '', '2026-02-30', '2026-12-10T00:00:00.000Z', '10/12/2026', 1764547200000])(
      'recusa o vencimento %j na criação e na edição',
      (dueDate) => {
        expect(createChargeRequestSchema.safeParse({ ...valid, dueDate }).success).toBe(false)
        expect(updateChargeRequestSchema.safeParse({ dueDate }).success).toBe(false)
      },
    )

    it.each(['0001-01-01', '2021-12-06', '2036-12-08', '9999-12-31'])(
      'recusa o vencimento %s fora da faixa de 5 anos atrás a 10 anos à frente',
      (dueDate) => {
        const issue = createChargeRequestSchema.safeParse({ ...valid, dueDate }).error?.issues[0]
        expect(issue).toMatchObject({
          path: ['dueDate'],
          params: { i18nKey: 'dueDateOutOfRange' },
        })
        expect(updateChargeRequestSchema.safeParse({ dueDate }).success).toBe(false)
      },
    )

    it.each(['2021-12-07', '2036-12-07'])(
      'aceita o vencimento %s no limite da faixa',
      (dueDate) => {
        expect(createChargeRequestSchema.safeParse({ ...valid, dueDate }).success).toBe(true)
        expect(updateChargeRequestSchema.safeParse({ dueDate }).success).toBe(true)
      },
    )

    it('converte o vencimento na data do calendário em UTC', () => {
      expect(createChargeRequestSchema.parse({ ...valid, dueDate: '2026-03-01' }).dueDate).toEqual(
        new Date('2026-03-01T00:00:00.000Z'),
      )
    })

    it.each([10.005, 0.001, '99.999'])('recusa valor com mais de 2 casas: %j', (amount) => {
      const result = createChargeRequestSchema.safeParse({ ...valid, amount })
      expect(result.error?.issues.map(({ code, path }) => [code, path.join('.')])).toEqual([
        ['not_multiple_of', 'amount'],
      ])
    })

    it.each([0.01, 0.07, 0.1, 1500.1, '10.50', 9999999999.99])(
      'aceita valor com até 2 casas: %j',
      (amount) => {
        expect(createChargeRequestSchema.safeParse({ ...valid, amount }).success).toBe(true)
      },
    )

    it('recusa pagamento no futuro de São Paulo mesmo quando o UTC já virou o dia', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-02T02:30:00.000Z'))
      const payment = { paymentMethod: 'PIX' }

      const future = registerChargePaymentRequestSchema.safeParse({
        ...payment,
        paidAt: '2026-12-02',
      })
      expect(future.error?.issues).toEqual([
        expect.objectContaining({
          path: ['paidAt'],
          params: { i18nKey: 'paymentDateFuture' },
        }),
      ])
      expect(
        registerChargePaymentRequestSchema.parse({ ...payment, paidAt: '2026-12-01' }).paidAt,
      ).toEqual(new Date('2026-12-01T00:00:00.000Z'))
    })

    it.each([null, 0, '', '2099-12-01T10:00:00.000Z', '2099-02-30'])(
      'recusa a data de pagamento %j só com o erro de data inválida',
      (paidAt) => {
        const result = registerChargePaymentRequestSchema.safeParse({
          paymentMethod: 'PIX',
          paidAt,
        })
        expect(result.error?.issues).toHaveLength(1)
        expect(result.error?.issues[0]).toMatchObject({ path: ['paidAt'] })
        expect(result.error?.issues[0]).not.toHaveProperty('params')
      },
    )
  })

  it('o motivo de cancelamento e de estorno é obrigatório', () => {
    expect(chargeReasonRequestSchema.safeParse({ reason: ' ' }).success).toBe(false)
    expect(chargeReasonRequestSchema.safeParse({ reason: 'Pix devolvido' }).success).toBe(true)
  })

  it('o comprovante aceita PDF, JPG e PNG até 10 MB', () => {
    const base = { name: 'c.pdf', size: 100, sha256: 'a'.repeat(64) }
    expect(
      initChargeReceiptUploadRequestSchema.safeParse({ ...base, contentType: 'image/png' }).success,
    ).toBe(true)
    expect(
      initChargeReceiptUploadRequestSchema.safeParse({ ...base, contentType: 'text/html' }).success,
    ).toBe(false)
    expect(
      initChargeReceiptUploadRequestSchema.safeParse({
        ...base,
        contentType: 'application/pdf',
        size: 10 * 1024 * 1024 + 1,
      }).success,
    ).toBe(false)
  })
})
