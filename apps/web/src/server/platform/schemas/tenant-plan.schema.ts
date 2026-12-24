import '@server/openapi/zod-extend'
import { z } from 'zod'

import { monthlyChargeSchema, tenantAccountTypeSchema, tenantStatusSchema } from './tenant.schema'

export const planCapacitySchema = z
  .object({
    usageUnit: z.enum(['PROPERTIES', 'BROKERS']),
    used: z.number().int(),
    includedUnits: z.number().int(),
    remainingUnits: z.number().int(),
    blocksOverage: z.boolean().openapi({
      description:
        'true quando o plano não cobra unidade extra: passar do incluído fica bloqueado.',
    }),
    state: z.enum(['AVAILABLE', 'NEAR_LIMIT', 'LIMIT_REACHED']).openapi({
      description: 'NEAR_LIMIT a partir de 80% do incluído ou quando falta 1 unidade.',
    }),
  })
  .openapi('PlanCapacity')

export const tenantPlanResponseSchema = z
  .object({
    plan: z.object({
      accountType: tenantAccountTypeSchema,
      status: tenantStatusSchema,
      billingExempt: z.boolean().openapi({
        description:
          'true para conta interna isenta: sem cobrança, sem bloqueio e sem limite do plano.',
        example: false,
      }),
      monthlyPrice: z.number().openapi({ example: 99.99 }),
      extraUnitPrice: z.number().openapi({ example: 9.99 }),
      capacity: planCapacitySchema,
      monthlyCharge: monthlyChargeSchema,
    }),
  })
  .openapi('TenantPlanResponse')
