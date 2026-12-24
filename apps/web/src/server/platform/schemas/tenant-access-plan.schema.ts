import '@server/openapi/zod-extend'
import { z } from 'zod'

import { tenantAccountTypeSchema } from './tenant.schema'

export const tenantPlanOptionSchema = z
  .object({
    accountType: tenantAccountTypeSchema,
    usageUnit: z.enum(['PROPERTIES', 'BROKERS']),
    monthlyPrice: z.number().openapi({ example: 99.99 }),
    includedUnits: z.number().int(),
    extraUnitPrice: z.number().openapi({ example: 9.99 }),
    current: z.boolean().openapi({
      description: 'true no plano do tipo de conta do tenant: é o único que ele pode pagar.',
    }),
  })
  .openapi('TenantPlanOption')

export const tenantPlanOptionsResponseSchema = z
  .object({ plans: z.array(tenantPlanOptionSchema) })
  .openapi('TenantPlanOptionsResponse')

export const tenantAccessPlanSchema = z
  .object({
    accessUntil: z.string().nullable().openapi({
      format: 'date',
      example: '2027-01-17',
      description: 'Último dia de acesso pago (dia de Brasília). null antes do primeiro pagamento.',
    }),
    hasAccess: z.boolean().openapi({
      description:
        'false quando a conta está SUSPENDED ou quando está ACTIVE com o acesso vencido e não é isenta.',
    }),
    billingExempt: z.boolean(),
    monthlyPrice: z.number().openapi({
      example: 99.99,
      description: 'Preço de 1 mês de acesso no plano do tipo de conta.',
    }),
    paymentAvailable: z.boolean().openapi({
      description: 'false quando o pagamento está desligado ou sem configuração.',
    }),
    pendingPaymentId: z.string().nullable().openapi({
      description: 'Id no Asaas da cobrança de 1 mês criada e ainda não paga.',
    }),
    pendingValue: z.number().nullable().openapi({
      example: 99.9,
      description: 'Valor da cobrança pendente. null sem cobrança pendente.',
    }),
    pendingDueDate: z.string().nullable().openapi({
      format: 'date',
      example: '2027-04-10',
      description:
        'Vencimento da cobrança pendente (dia de Brasília). null sem cobrança pendente ou sem data.',
    }),
  })
  .openapi('TenantAccessPlan')

export const tenantAccessPlanResponseSchema = z
  .object({ accessPlan: tenantAccessPlanSchema })
  .openapi('TenantAccessPlanResponse')

export const accessPaymentPixSchema = z
  .object({
    paymentId: z.string(),
    value: z.number(),
    dueDate: z.string().openapi({ example: '2026-12-17' }),
    encodedImage: z.string().openapi({ description: 'Imagem PNG do QR Code em base64.' }),
    payload: z.string().openapi({ description: 'Pix copia e cola.' }),
    expirationDate: z.string(),
  })
  .openapi('AccessPaymentPix')

export const accessPaymentCheckoutSchema = z
  .object({
    paymentId: z.string(),
    value: z.number(),
    dueDate: z.string().openapi({ example: '2026-12-17' }),
    url: z.string().openapi({
      description:
        'Página do Asaas onde a pessoa digita o cartão. Os dados não passam pelo Ketris.',
    }),
  })
  .openapi('AccessPaymentCheckout')

export const startAccessPaymentRequestSchema = z
  .object({ paymentMethod: z.enum(['PIX', 'CREDIT_CARD']) })
  .strict()
  .openapi('StartAccessPaymentRequest')

export const startAccessPaymentResponseSchema = z
  .object({
    pix: accessPaymentPixSchema.nullable().openapi({ description: 'null no cartão.' }),
    cardCheckout: accessPaymentCheckoutSchema.nullable().openapi({ description: 'null no Pix.' }),
  })
  .openapi('StartAccessPaymentResponse')

export const accessPaymentWebhookEventSchema = z
  .object({
    event: z.string().min(1),
    payment: z
      .object({
        id: z.string().min(1),
        billingType: z.string().nullish(),
        clientPaymentDate: z.string().nullish().openapi({ example: '2027-03-08' }),
        paymentDate: z.string().nullish().openapi({ example: '2027-03-08' }),
        confirmedDate: z.string().nullish().openapi({ example: '2027-03-08' }),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough()
  .openapi('AccessPaymentWebhookEvent')

export const accessPaymentWebhookResponseSchema = z
  .object({ received: z.literal(true) })
  .openapi('AccessPaymentWebhookResponse')
