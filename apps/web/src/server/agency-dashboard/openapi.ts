import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import { agencyOnboardingResponseSchema } from './schemas/agency-onboarding.schema'
import { agencyOverviewResponseSchema } from './schemas/agency-overview.schema'

export function registerAgencyDashboardOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/agency-dashboard/overview',
    tags: ['Agency Dashboard'],
    summary: 'Visão geral consolidada da agência (tenant), restrita a OWNER/ADMIN',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Visão geral da agência para o tenant autenticado.',
        content: { 'application/json': { schema: agencyOverviewResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator sem permissão para ver a visão geral da agência.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/agency-dashboard/onboarding',
    tags: ['Agency Dashboard'],
    summary: 'Primeiros passos da imobiliária, restrito ao dono de uma conta AGENCY',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Situação de cada passo e se a lista foi dispensada.',
        content: { 'application/json': { schema: agencyOnboardingResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator que não é o dono de uma conta de imobiliária (AGENCY).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/agency-dashboard/onboarding/dismiss',
    tags: ['Agency Dashboard'],
    summary: 'Dispensa a lista de primeiros passos para toda a imobiliária',
    description:
      'Idempotente: repetir não muda nada e mantém quem dispensou e quando na primeira vez.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Primeiros passos já dispensados.',
        content: { 'application/json': { schema: agencyOnboardingResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator que não é o dono de uma conta de imobiliária (AGENCY).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
