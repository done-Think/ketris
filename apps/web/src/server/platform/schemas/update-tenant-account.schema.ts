import '@server/openapi/zod-extend'
import { z } from 'zod'

import { platformTenantSchema, tenantAccountTypeSchema, tenantStatusSchema } from './tenant.schema'

export const updateTenantAccountRequestSchema = z
  .object({
    accountType: tenantAccountTypeSchema,
    status: tenantStatusSchema,
    billingExempt: z
      .boolean()
      .optional()
      .openapi({
        description:
          'Conta interna isenta: sem fatura, sem bloqueio no fim do teste ou por atraso, fora do MRR ' +
          'e sem limite do plano. Omitido mantém o valor atual.',
        example: false,
      }),
  })
  .strict()
  .openapi('UpdateTenantAccountRequest')

export const updateTenantAccountResponseSchema = z
  .object({
    tenant: platformTenantSchema,
  })
  .openapi('UpdateTenantAccountResponse')
