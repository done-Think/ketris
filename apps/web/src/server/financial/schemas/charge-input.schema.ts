import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import { isDueDateInRange } from '@shared/contracts/financial/charge-due-date'
import { isFuturePaymentDate } from '@shared/contracts/financial/charge-payment-date'
import { chargeStatusSchema, chargeTypeSchema, newChargeStatusSchema } from './charge.schema'

const descriptionSchema = z.string().trim().min(1).max(500)
const amountSchema = z.coerce
  .number()
  .positive()
  .max(9999999999.99)
  .multipleOf(0.01)
  .openapi({ multipleOf: 0.01 })
const calendarDateSchema = z.string().date()
const toCalendarDate = (value: string) => new Date(`${value}T00:00:00.000Z`)
const dueDateSchema = calendarDateSchema
  .pipe(
    z
      .string()
      .refine((value) => isDueDateInRange(value), validationRefinement('dueDateOutOfRange')),
  )
  .transform(toCalendarDate)
  .openapi({
    type: 'string',
    format: 'date',
    example: '2026-12-10',
    description:
      'Vencimento (AAAA-MM-DD), de 5 anos atrás até 10 anos à frente no fuso de São Paulo.',
  })
const paidAtSchema = calendarDateSchema
  .pipe(
    z
      .string()
      .refine((value) => !isFuturePaymentDate(value), validationRefinement('paymentDateFuture')),
  )
  .transform(toCalendarDate)
  .openapi({
    type: 'string',
    format: 'date',
    example: '2026-12-01',
    description: 'Data do pagamento (AAAA-MM-DD), no máximo hoje no fuso de São Paulo.',
  })
const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .transform((value) => ({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) - 1 }))
  .openapi({ type: 'string', example: '2026-10', description: 'Mês no formato AAAA-MM.' })

export const createChargeRequestSchema = z
  .object({
    contractId: z.string().trim().min(1).max(64).optional(),
    description: descriptionSchema.optional(),
    type: chargeTypeSchema,
    amount: amountSchema,
    dueDate: dueDateSchema,
    status: newChargeStatusSchema,
  })
  .strict()
  .refine((value) => Boolean(value.contractId) || Boolean(value.description), {
    ...validationRefinement('descriptionRequired'),
    path: ['description'],
  })
  .openapi('CreateChargeRequest')

export const updateChargeRequestSchema = z
  .object({
    description: descriptionSchema.nullable().optional(),
    type: chargeTypeSchema.optional(),
    amount: amountSchema.optional(),
    dueDate: dueDateSchema.optional(),
  })
  .strict()
  .openapi('UpdateChargeRequest', {
    description:
      'Não troca status. Cobrança paga ou cancelada só aceita mudança de descrição (409 CHARGE_LOCKED).',
  })

export const registerChargePaymentRequestSchema = z
  .object({
    paidAt: paidAtSchema,
    paymentMethod: z.string().trim().min(1).max(100),
    receiptUploadToken: z.string().min(1).max(8000).optional(),
  })
  .strict()
  .openapi('RegisterChargePaymentRequest')

export const chargeReasonRequestSchema = z
  .object({ reason: z.string().trim().min(3).max(500) })
  .strict()
  .openapi('ChargeReasonRequest')

export const waiveChargeLateFeesRequestSchema = z
  .object({
    waiveLateFee: z.boolean().openapi({ description: 'Dispensa a multa por atraso.' }),
    waiveInterest: z.boolean().openapi({ description: 'Dispensa os juros por atraso.' }),
    reason: z.string().trim().min(3).max(500),
  })
  .strict()
  .refine((value) => value.waiveLateFee || value.waiveInterest, {
    ...validationRefinement('lateFeeWaiverChoiceRequired'),
    path: ['waiveLateFee'],
  })
  .openapi('WaiveChargeLateFeesRequest')

export const listChargesQuerySchema = z
  .object({
    type: chargeTypeSchema.optional(),
    status: chargeStatusSchema.optional(),
    search: z.string().trim().min(1).max(200).optional(),
    dueMonth: monthSchema.optional(),
    contractId: z.string().trim().min(1).max(64).optional(),
    page: z.coerce.number().int().positive().max(1000000).optional(),
    pageSize: z.coerce.number().int().positive().max(100).optional(),
  })
  .strict()
  .openapi('ListChargesQuery')

export const financialSummaryQuerySchema = z
  .object({ month: monthSchema.optional() })
  .strict()
  .openapi('FinancialSummaryQuery')

export const ownerStatementQuerySchema = z
  .object({ month: monthSchema.optional() })
  .strict()
  .openapi('OwnerStatementQuery')

export const exportOwnerStatementQuerySchema = z
  .object({
    month: monthSchema,
    format: z.enum(['csv', 'pdf']),
    locale: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR'),
  })
  .strict()
  .openapi('ExportOwnerStatementQuery')

export const ownerIncomeReportQuerySchema = z
  .object({
    year: z
      .string()
      .regex(/^\d{4}$/)
      .transform(Number),
    locale: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR'),
  })
  .strict()
  .openapi('OwnerIncomeReportQuery')

export const exportChargesQuerySchema = z
  .object({ month: monthSchema, locale: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR') })
  .strict()
  .openapi('ExportChargesQuery')
