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
      description: 'true no plano do tipo de conta do tenant: é o único que ele pode assinar.',
    }),
  })
  .openapi('TenantPlanOption')

export const tenantPlanOptionsResponseSchema = z
  .object({ plans: z.array(tenantPlanOptionSchema) })
  .openapi('TenantPlanOptionsResponse')

export const tenantSubscriptionSchema = z
  .object({
    active: z.boolean().openapi({
      description: 'true quando a conta pode publicar imóveis (conta ACTIVE).',
    }),
    status: z.enum(['NONE', 'PENDING', 'ACTIVE']).openapi({
      description: 'NONE: nunca assinou. PENDING: assinatura criada, ainda não paga.',
    }),
    monthlyPrice: z.number().nullable(),
    paymentAvailable: z.boolean().openapi({
      description: 'false quando o pagamento está desligado ou sem configuração.',
    }),
  })
  .openapi('TenantSubscription')

export const tenantSubscriptionResponseSchema = z
  .object({ subscription: tenantSubscriptionSchema })
  .openapi('TenantSubscriptionResponse')

export const subscriptionPixSchema = z
  .object({
    paymentId: z.string(),
    value: z.number(),
    dueDate: z.string().openapi({ example: '2026-12-17' }),
    encodedImage: z.string().openapi({ description: 'Imagem PNG do QR Code em base64.' }),
    payload: z.string().openapi({ description: 'Pix copia e cola.' }),
    expirationDate: z.string(),
  })
  .openapi('SubscriptionPix')

export const subscriptionCardCheckoutSchema = z
  .object({
    paymentId: z.string(),
    value: z.number(),
    dueDate: z.string().openapi({ example: '2026-12-17' }),
    url: z.string().openapi({
      description:
        'Página do Asaas onde a pessoa digita o cartão. Os dados não passam pelo Ketris.',
    }),
  })
  .openapi('SubscriptionCardCheckout')

export const startTenantSubscriptionRequestSchema = z
  .object({ paymentMethod: z.enum(['PIX', 'CREDIT_CARD']) })
  .strict()
  .openapi('StartTenantSubscriptionRequest')

export const startTenantSubscriptionResponseSchema = z
  .object({
    subscription: tenantSubscriptionSchema,
    pix: subscriptionPixSchema.nullable().openapi({
      description: 'null no cartão ou enquanto o Asaas ainda não gerou a mensalidade.',
    }),
    cardCheckout: subscriptionCardCheckoutSchema.nullable().openapi({
      description: 'null no Pix ou enquanto o Asaas ainda não gerou a mensalidade.',
    }),
  })
  .openapi('StartTenantSubscriptionResponse')

export const subscriptionWebhookEventSchema = z
  .object({
    event: z.string().min(1),
    payment: z
      .object({ id: z.string().min(1), subscription: z.string().nullish() })
      .passthrough()
      .nullish(),
  })
  .passthrough()
  .openapi('SubscriptionWebhookEvent')

export const subscriptionWebhookResponseSchema = z
  .object({ received: z.literal(true) })
  .openapi('SubscriptionWebhookResponse')
