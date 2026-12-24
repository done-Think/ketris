import { z } from 'zod'

export const asaasCustomerListSchema = z.object({
  data: z.array(z.object({ id: z.string().min(1) })),
})

export const asaasResourceSchema = z.object({ id: z.string().min(1) })

export const asaasSubscriptionSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  deleted: z.boolean().nullish(),
})

export const asaasSubscriptionListSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().min(1),
      status: z.string(),
      externalReference: z.string().nullish(),
    }),
  ),
})

export const asaasSubscriptionPaymentListSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().min(1),
      status: z.string(),
      value: z.number(),
      dueDate: z.string(),
      invoiceUrl: z.string().startsWith('https://'),
    }),
  ),
})

export const asaasPixQrCodeSchema = z.object({
  encodedImage: z.string(),
  payload: z.string(),
  expirationDate: z.string(),
})
