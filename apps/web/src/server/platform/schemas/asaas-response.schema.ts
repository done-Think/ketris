import { z } from 'zod'

export const asaasCustomerListSchema = z.object({
  data: z.array(z.object({ id: z.string().min(1) })),
})

export const asaasResourceSchema = z.object({ id: z.string().min(1) })

export const asaasPaymentSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  deleted: z.boolean().optional(),
  value: z.number(),
  dueDate: z.string(),
  invoiceUrl: z.string().startsWith('https://'),
  billingType: z.string().nullish(),
  clientPaymentDate: z.string().nullish(),
  paymentDate: z.string().nullish(),
  confirmedDate: z.string().nullish(),
})

export const asaasPixQrCodeSchema = z.object({
  encodedImage: z.string(),
  payload: z.string(),
  expirationDate: z.string(),
})
