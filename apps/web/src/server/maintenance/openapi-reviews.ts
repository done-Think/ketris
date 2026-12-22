import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  maintenanceProviderReviewsResponseSchema,
  maintenanceTicketReviewRequestSchema,
  maintenanceTicketReviewResponseSchema,
  maintenanceTicketReviewStatusSchema,
} from './schemas/maintenance-review.schema'
import { maintenanceTicketIdParamsSchema } from './schemas/maintenance-ticket.schema'

const errorContent = { content: { 'application/json': { schema: errorResponseSchema } } }

const ticketNotFound = {
  description:
    'Chamado inexistente, de outra imobiliária ou fora do acesso de quem pede (MAINTENANCE_TICKET_NOT_FOUND).',
  ...errorContent,
}

const rateLimited = {
  description: 'Mais de 20 avaliações ou edições na última hora (RATE_LIMIT_EXCEEDED).',
  ...errorContent,
}

const reviewBody = {
  required: true,
  content: { 'application/json': { schema: maintenanceTicketReviewRequestSchema } },
}

export function registerMaintenanceReviewsOpenApi(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: 'get',
    path: '/maintenance/providers/{id}/reviews',
    tags: ['Maintenance'],
    summary: 'Mostra a nota do prestador, a nota por critério e os últimos comentários',
    description:
      'Só para a gestão e os corretores do tenant do prestador, inclusive prestador inativo. Conta só avaliações publicadas e não removidas do próprio tenant. ' +
      'Os comentários (até 5, mais recentes primeiro) trazem só o papel de quem avaliou, nunca o nome.',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema },
    responses: {
      200: {
        description: 'Avaliações do prestador.',
        content: { 'application/json': { schema: maintenanceProviderReviewsResponseSchema } },
      },
      403: { description: 'Papel sem acesso às notas da imobiliária.', ...errorContent },
      404: {
        description:
          'Prestador inexistente ou de outra imobiliária (MAINTENANCE_PROVIDER_NOT_FOUND).',
        ...errorContent,
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/maintenance/tickets/{id}/review',
    tags: ['Maintenance'],
    summary: 'Mostra a avaliação do prestador que quem pede pode fazer ou já fez no chamado',
    description:
      'A gestão (OWNER) da imobiliária do chamado avalia qualidade, prazo e preço; o inquilino do imóvel avalia atendimento e resolução. Para os outros papéis, criteria vem vazio. ' +
      'canReview só é verdadeiro com o chamado em RESOLVED, prestador cadastrado, nenhuma avaliação feita (nem removida pela moderação) e até reviewableUntil, o fim do 30º dia depois da conclusão no fuso de São Paulo. ' +
      'review traz só a avaliação da própria pessoa, com editableUntil.',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema },
    responses: {
      200: {
        description: 'Situação da avaliação de quem pede.',
        content: { 'application/json': { schema: maintenanceTicketReviewStatusSchema } },
      },
      404: ticketNotFound,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets/{id}/review',
    tags: ['Maintenance'],
    summary: 'Avalia o prestador do chamado concluído',
    description:
      'Uma nota inteira de 1 a 5 para cada critério do papel de quem avalia, uma vez cada, e comentário opcional de até 1000 caracteres. ' +
      'Cada pessoa avalia o chamado uma vez; a nota fica com o prestador que fez o serviço, mesmo que o chamado seja reaberto depois.',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema, body: reviewBody },
    responses: {
      201: {
        description: 'Avaliação gravada.',
        content: { 'application/json': { schema: maintenanceTicketReviewResponseSchema } },
      },
      400: {
        description:
          'Corpo inválido, nota fora de 1 a 5 (REVIEW_INVALID_SCORE), critério que o papel não avalia (REVIEW_CRITERIA_MISMATCH) ou comentário longo (REVIEW_COMMENT_TOO_LONG).',
        ...errorContent,
      },
      403: {
        description:
          'Chamado não concluído, sem prestador cadastrado ou papel que não avalia (REVIEW_NOT_ELIGIBLE).',
        ...errorContent,
      },
      404: ticketNotFound,
      409: {
        description:
          'A pessoa já avaliou este chamado (REVIEW_ALREADY_EXISTS) ou o prazo de 30 dias terminou (REVIEW_WINDOW_CLOSED).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/maintenance/tickets/{id}/review',
    tags: ['Maintenance'],
    summary: 'Edita a própria avaliação do prestador do chamado',
    description:
      'Troca as notas dos mesmos critérios e o comentário (sem comment, o comentário atual fica). Vale até o fim do 7º dia depois da avaliação, no fuso de São Paulo. A avaliação oculta pela moderação continua oculta.',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema, body: reviewBody },
    responses: {
      200: {
        description: 'Avaliação editada.',
        content: { 'application/json': { schema: maintenanceTicketReviewResponseSchema } },
      },
      400: {
        description:
          'Corpo inválido, nota fora de 1 a 5, critério diferente do avaliado ou comentário longo.',
        ...errorContent,
      },
      404: {
        description:
          'Chamado fora do acesso (MAINTENANCE_TICKET_NOT_FOUND) ou a pessoa ainda não avaliou este chamado (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
      409: {
        description: 'O prazo de 7 dias para editar terminou (REVIEW_EDIT_WINDOW_CLOSED).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })
}
