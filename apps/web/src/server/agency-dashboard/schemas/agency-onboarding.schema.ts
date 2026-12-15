import '@server/openapi/zod-extend'
import { z } from 'zod'

import { agencyOnboardingStepKeys } from '../domain/agency-onboarding'

export const agencyOnboardingStepKeySchema = z.enum(agencyOnboardingStepKeys).openapi({
  description:
    'PUBLISH_PROFILE: perfil público publicado. INVITE_TEAM: corretor ativo, aprovado ou convidado. ADD_PROPERTY: algum imóvel cadastrado, em qualquer situação. CREATE_CONTRACT: algum contrato que não esteja cancelado.',
})

export const agencyOnboardingStepSchema = z
  .object({
    key: agencyOnboardingStepKeySchema,
    completed: z.boolean(),
  })
  .openapi('AgencyOnboardingStep')

export const agencyOnboardingResponseSchema = z
  .object({
    steps: z.array(agencyOnboardingStepSchema).openapi({
      description:
        'Os quatro primeiros passos, sempre na mesma ordem, calculados a partir dos dados.',
    }),
    dismissed: z.boolean().openapi({
      description: 'A imobiliária dispensou a lista de primeiros passos. Vale para toda a equipe.',
    }),
  })
  .openapi('AgencyOnboardingResponse')
