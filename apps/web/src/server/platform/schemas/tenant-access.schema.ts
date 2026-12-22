import '@server/openapi/zod-extend'
import { z } from 'zod'

export const tenantAccessResponseSchema = z
  .object({
    access: z.object({
      trialEndsAt: z
        .string()
        .nullable()
        .openapi({ description: 'ISO 8601: fim do teste grátis; null fora do teste.' }),
      trialExpired: z.boolean().openapi({
        description:
          'true quando a conta continua em teste e a data de fim já passou: o uso fica ' +
          'bloqueado até o plano ser ativado.',
      }),
      suspended: z.boolean().openapi({
        description:
          'true quando o pagamento da conta está atrasado (SUSPENDED): dono e corretores só ' +
          'acessam o plano até o pagamento ser confirmado.',
      }),
    }),
  })
  .openapi('TenantAccessResponse')
