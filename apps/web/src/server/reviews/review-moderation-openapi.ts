import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  receivedReviewsQuerySchema,
  receivedReviewsResponseSchema,
  reviewDisputeRequestSchema,
  reviewDisputeResponseSchema,
  reviewIdParamsSchema,
  reviewReplyRequestSchema,
  reviewReplyResponseSchema,
} from './schemas/review-moderation.schema'

const errorContent = { content: { 'application/json': { schema: errorResponseSchema } } }
const json = <T>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})
const unauthorized = { description: 'Sem sessão válida.', ...errorContent }
const reviewNotFound = {
  description:
    'Avaliação inexistente, de outra imobiliária, aguardando moderação ou removida (REVIEW_NOT_FOUND).',
  ...errorContent,
}

export function registerReviewModerationOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/reviews/received',
    tags: ['Reviews'],
    summary: 'Lista as avaliações recebidas pela imobiliária ou pelo corretor logado',
    description:
      'subject=agency: só o gestor (OWNER), com as avaliações da imobiliária e as de todos os corretores dela (subjectType e subjectName dizem quem foi avaliado). ' +
      'subject=broker: só as avaliações do próprio usuário. permissions diz, em cada linha, o que quem pede pode fazer: o gestor contesta qualquer uma e responde a de corretor só quando o corretor está inativo; a resposta só é editada por quem a escreveu. ' +
      'Mostra só as avaliações que contam na nota (aprovadas ou com o comentário ocultado pela moderação); as que aguardam moderação ou foram removidas não aparecem. ' +
      'filter=unanswered traz os comentários publicados ainda sem resposta; filter=disputed, as contestadas. Mais novas primeiro, paginadas.',
    security: [{ bearerAuth: [] }],
    request: { query: receivedReviewsQuerySchema },
    responses: {
      200: json(receivedReviewsResponseSchema, 'Página de avaliações recebidas.'),
      400: { description: 'Parâmetros inválidos.', ...errorContent },
      401: unauthorized,
      403: {
        description:
          'subject=agency pedido por quem não é gestor, ou subject=broker por quem não é da equipe (OWNER ou AGENT).',
        ...errorContent,
      },
    },
  })

  const replyDescription =
    'Uma resposta pública por avaliação, a um comentário que está publicado no perfil. Imobiliária: o gestor (OWNER). ' +
    'Corretor: o próprio corretor, ou o gestor quando o corretor está inativo. A resposta passa pelo mesmo filtro dos comentários: ' +
    'com telefone, e-mail, CPF, link ou palavrão ela fica aguardando moderação (moderationStatus PENDING). Pode ser editada até o fim do 7º dia (São Paulo) depois de criada.'

  registry.registerPath({
    method: 'post',
    path: '/reviews/{id}/reply',
    tags: ['Reviews'],
    summary: 'Responde em público uma avaliação recebida',
    description: replyDescription,
    security: [{ bearerAuth: [] }],
    request: {
      params: reviewIdParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: reviewReplyRequestSchema } },
      },
    },
    responses: {
      201: json(reviewReplyResponseSchema, 'Resposta gravada.'),
      400: { description: 'Corpo inválido ou resposta acima de 1000 caracteres.', ...errorContent },
      401: unauthorized,
      403: { description: 'Quem chama não pode responder esta avaliação.', ...errorContent },
      404: reviewNotFound,
      409: {
        description:
          'A avaliação já tem resposta (REVIEW_REPLY_EXISTS) ou o comentário não é público (REVIEW_REPLY_NOT_ALLOWED).',
        ...errorContent,
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/reviews/{id}/reply',
    tags: ['Reviews'],
    summary: 'Edita a resposta pública dentro de 7 dias',
    description: replyDescription,
    security: [{ bearerAuth: [] }],
    request: {
      params: reviewIdParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: reviewReplyRequestSchema } },
      },
    },
    responses: {
      200: json(reviewReplyResponseSchema, 'Resposta atualizada.'),
      400: { description: 'Corpo inválido ou resposta acima de 1000 caracteres.', ...errorContent },
      401: unauthorized,
      403: {
        description:
          'Quem chama não pode editar esta resposta: só quem a escreveu edita (FORBIDDEN).',
        ...errorContent,
      },
      404: {
        description:
          'Avaliação não encontrada (REVIEW_NOT_FOUND) ou sem resposta (REVIEW_REPLY_NOT_FOUND).',
        ...errorContent,
      },
      409: {
        description:
          'O comentário deixou de ser público (REVIEW_REPLY_NOT_ALLOWED), prazo de edição encerrado (REVIEW_REPLY_EDIT_WINDOW_CLOSED) ou resposta removida pela moderação (REVIEW_LOCKED_BY_MODERATION).',
        ...errorContent,
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/reviews/{id}/dispute',
    tags: ['Reviews'],
    summary: 'Pede à Ketris a remoção de uma avaliação recebida (contestação)',
    description:
      'Uma contestação por avaliação. Imobiliária: o gestor (OWNER). Corretor: o próprio corretor ou o gestor. ' +
      'A avaliação continua publicada até a decisão da moderação e, enquanto a contestação está aberta, quem avaliou não consegue editá-la. Quem contestou recebe a decisão no sino e por e-mail.',
    security: [{ bearerAuth: [] }],
    request: {
      params: reviewIdParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: reviewDisputeRequestSchema } },
      },
    },
    responses: {
      201: json(reviewDisputeResponseSchema, 'Contestação registrada.'),
      400: {
        description: 'Motivo inválido ou explicação fora de 20 a 1000 caracteres.',
        ...errorContent,
      },
      401: unauthorized,
      403: { description: 'Quem chama não pode contestar esta avaliação.', ...errorContent },
      404: reviewNotFound,
      409: {
        description: 'A avaliação já foi contestada (REVIEW_DISPUTE_EXISTS).',
        ...errorContent,
      },
    },
  })
}
