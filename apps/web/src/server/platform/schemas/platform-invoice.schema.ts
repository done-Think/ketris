import '@server/openapi/zod-extend'
import { z } from 'zod'

import { PLATFORM_INVOICE_STATUSES } from '../domain/platform-invoice'

import { platformTenantSchema, tenantAccountTypeSchema } from './tenant.schema'

export const platformInvoiceParamsSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    invoiceId: z.string().trim().min(1).max(64),
  })
  .strict()

export const platformInvoiceSchema = z
  .object({
    id: z.string(),
    tenantId: z.string(),
    referenceMonth: z
      .string()
      .openapi({ description: 'Primeiro dia do mês cobrado (ISO 8601, UTC).' }),
    dueDate: z.string().openapi({ description: 'Vencimento (ISO 8601, UTC). Sempre no dia 10.' }),
    accountType: tenantAccountTypeSchema,
    usage: z.number().int(),
    includedUnits: z.number().int(),
    extraUnits: z.number().int(),
    basePrice: z.number(),
    extraAmount: z.number(),
    total: z.number().openapi({ example: 119.97 }),
    status: z.enum(PLATFORM_INVOICE_STATUSES),
    overdue: z.boolean().openapi({ description: 'true quando está em aberto e já venceu.' }),
    paidAt: z.string().nullable(),
    paidByName: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi('PlatformInvoice')

export const listTenantInvoicesResponseSchema = z
  .object({
    invoices: z.array(platformInvoiceSchema),
  })
  .openapi('ListTenantInvoicesResponse')

export const markPlatformInvoicePaidResponseSchema = z
  .object({
    invoice: platformInvoiceSchema,
    tenant: platformTenantSchema,
  })
  .openapi('MarkPlatformInvoicePaidResponse')
