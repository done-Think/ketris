import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  publicReviewCommentsQuerySchema,
  publicReviewCommentsResponseSchema,
  reviewReportParamsSchema,
  reviewReportRequestSchema,
} from './schemas/review-comments.schema'
import { marketplaceIdParamsSchema } from './schemas/route-params.schema'

const errorContent = { content: { 'application/json': { schema: errorResponseSchema } } }
const commentsResponse = {
  description: 'Página de comentários públicos.',
  content: { 'application/json': { schema: publicReviewCommentsResponseSchema } },
}
const commentsDescription =
  'Rota pública, sem autenticação. 404 se o perfil não existir ou não estiver publicado. Só aparecem comentários aprovados, escritos depois da regra de publicação ' +
  '(os antigos continuam visíveis só para o avaliado), sem o nome de quem avaliou: vai o tipo de relação. A resposta do avaliado aparece quando aprovada. Mais novos primeiro.'

export function registerReviewCommentsOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/marketplace/agencies/{id}/reviews',
    tags: ['Marketplace'],
    summary: 'Comentários públicos das avaliações de uma imobiliária',
    description: commentsDescription,
    request: { params: marketplaceIdParamsSchema, query: publicReviewCommentsQuerySchema },
    responses: {
      200: commentsResponse,
      400: { description: 'Parâmetros inválidos.', ...errorContent },
      404: { description: 'Perfil inexistente ou não publicado.', ...errorContent },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/marketplace/brokers/{id}/reviews',
    tags: ['Marketplace'],
    summary: 'Comentários públicos das avaliações de um corretor',
    description: commentsDescription,
    request: { params: marketplaceIdParamsSchema, query: publicReviewCommentsQuerySchema },
    responses: {
      200: commentsResponse,
      400: { description: 'Parâmetros inválidos.', ...errorContent },
      404: { description: 'Perfil inexistente ou não publicado.', ...errorContent },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/marketplace/reviews/{id}/reports',
    tags: ['Marketplace'],
    summary: 'Denuncia um comentário público',
    description:
      'Rota pública, sem login. A denúncia entra na fila de moderação e não tira o comentário do ar. Guarda só um hash do endereço de quem denunciou: ' +
      'a mesma pessoa denunciando de novo a mesma avaliação recebe 202 e não conta outra vez. Limite de 5 denúncias por hora por endereço.',
    request: {
      params: reviewReportParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: reviewReportRequestSchema } },
      },
    },
    responses: {
      202: { description: 'Denúncia recebida.' },
      400: { description: 'Motivo inválido ou detalhe acima de 500 caracteres.', ...errorContent },
      404: {
        description:
          'Comentário inexistente, que não está público ou de um avaliado sem perfil publicado (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
      429: {
        description: 'Mais de 5 denúncias na última hora (REVIEW_REPORT_RATE_LIMITED).',
        ...errorContent,
      },
    },
  })
}
