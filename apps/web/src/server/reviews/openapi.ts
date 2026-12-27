import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import { registerReviewModerationOpenApi } from './review-moderation-openapi'

import {
  invitationReviewRequestSchema,
  invitationReviewResponseSchema,
  reviewInvitationTokenParamsSchema,
} from './schemas/review-invitation.schema'

const errorContent = { content: { 'application/json': { schema: errorResponseSchema } } }

const invitationNotFound = {
  description: 'Token inexistente (REVIEW_INVITATION_NOT_FOUND).',
  ...errorContent,
}

const rateLimited = {
  description:
    'Mais de 20 envios ou edições do mesmo convite na última hora (RATE_LIMIT_EXCEEDED).',
  ...errorContent,
}

const invalidBody = {
  description:
    'Corpo inválido, critério diferente do pedido (REVIEW_CRITERIA_MISMATCH), nota fora de 1 a 5 ou comentário acima de 1000 caracteres.',
  ...errorContent,
}

const reviewBody = {
  required: true,
  content: { 'application/json': { schema: invitationReviewRequestSchema } },
}

const reviewResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: invitationReviewResponseSchema } },
})

export function registerReviewsOpenApi(registry: OpenAPIRegistry) {
  registerReviewModerationOpenApi(registry)

  registry.registerPath({
    method: 'get',
    path: '/reviews/invitations/{token}',
    tags: ['Reviews'],
    summary: 'Mostra o convite de avaliação de uma visita, aberto pelo link enviado ao interessado',
    description:
      'Rota pública, sem login: o token do link identifica o convite e a imobiliária. Traz o corretor, a imobiliária, o imóvel e a data da visita, o prazo e, depois de avaliar, as notas e o comentário dados. ' +
      'Estado OPEN: dá para avaliar até reviewableUntil (fim do 30º dia em São Paulo depois de a visita ser marcada como realizada). REVIEWED: já avaliado; canEdit diz se ainda dá para editar (7 dias). ' +
      'CLOSED: prazo encerrado ou visita que deixou de constar como realizada (as notas deixam de aparecer).',
    request: { params: reviewInvitationTokenParamsSchema },
    responses: {
      200: reviewResponse('Convite e, se houver, a avaliação feita.'),
      400: { description: 'Token em formato inválido.', ...errorContent },
      404: invitationNotFound,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/reviews/invitations/{token}',
    tags: ['Reviews'],
    summary: 'Avalia o corretor e a imobiliária da visita',
    description:
      'Rota pública, sem login. Grava as duas avaliações na mesma transação, com o mesmo comentário opcional, sem o nome de quem avalia. O comentário aparece no perfil público da imobiliária e do corretor, sem o nome de quem avaliou. Com telefone, e-mail, CPF, link ou palavrão, as duas avaliações (nota e comentário) ficam aguardando moderação (moderationStatus PENDING) e fora da média até a decisão.',
    request: { params: reviewInvitationTokenParamsSchema, body: reviewBody },
    responses: {
      201: reviewResponse('Avaliação gravada.'),
      400: invalidBody,
      404: invitationNotFound,
      409: {
        description:
          'Convite já usado (REVIEW_ALREADY_EXISTS) ou prazo encerrado (REVIEW_WINDOW_CLOSED).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/reviews/invitations/{token}',
    tags: ['Reviews'],
    summary: 'Edita a avaliação da visita dentro de 7 dias',
    description:
      'Rota pública, sem login. Troca as notas e o comentário das duas avaliações feitas pelo convite. Só vale até o fim do 7º dia em São Paulo depois do envio e enquanto a moderação não tiver decidido sobre elas e nenhuma tiver contestação aberta. O comentário editado passa de novo pelo filtro.',
    request: { params: reviewInvitationTokenParamsSchema, body: reviewBody },
    responses: {
      200: reviewResponse('Avaliação atualizada.'),
      400: invalidBody,
      404: {
        description: 'Token inexistente ou convite ainda sem avaliação (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
      409: {
        description:
          'Prazo de edição encerrado (REVIEW_EDIT_WINDOW_CLOSED), avaliação já decidida pela moderação ou com contestação aberta (REVIEW_LOCKED_BY_MODERATION).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })
}
