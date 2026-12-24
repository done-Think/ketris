import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  receivedReviewsQuerySchema,
  receivedReviewsResponseSchema,
  reviewDisputeRequestSchema,
  reviewDisputeResponseSchema,
  reviewIdParamsSchema,
  reviewModerationDecisionRequestSchema,
  reviewModerationDecisionResponseSchema,
  reviewModerationDetailSchema,
  reviewModerationParamsSchema,
  reviewModerationQueueQuerySchema,
  reviewModerationQueueResponseSchema,
  reviewModerationSummarySchema,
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
const moderatorForbidden = {
  description: 'Admin da plataforma sem o papel ADMIN ou ADMIN_AGENT.',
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

  registry.registerPath({
    method: 'get',
    path: '/platform/review-moderation',
    tags: ['Platform'],
    summary: 'Fila de moderação das avaliações',
    description:
      'Admins da plataforma ADMIN e ADMIN_AGENT. status=pending: avaliações seguradas pelo filtro, respostas seguradas de avaliações aprovadas, contestações abertas e denúncias não resolvidas, ' +
      'uma linha por visita (a avaliação da imobiliária e a do corretor feitas pelo mesmo convite juntas; avaliação de contrato sozinha), das mais antigas para as mais novas. ' +
      'reviewId é o da avaliação da imobiliária; subjects lista cada avaliado do grupo e reasons junta os motivos de todos. ' +
      'status=decided: grupos com decisão, da decisão mais nova para a mais antiga. Só avaliações publicadas; lista todas as imobiliárias.',
    security: [{ bearerAuth: [] }],
    request: { query: reviewModerationQueueQuerySchema },
    responses: {
      200: json(reviewModerationQueueResponseSchema, 'Página da fila.'),
      400: { description: 'Parâmetros inválidos.', ...errorContent },
      401: unauthorized,
      403: moderatorForbidden,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/review-moderation/summary',
    tags: ['Platform'],
    summary: 'Quantas avaliações aguardam moderação',
    description: 'Total da fila pendente, usado no item "Moderação" do menu da plataforma.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(reviewModerationSummarySchema, 'Total pendente.'),
      401: unauthorized,
      403: moderatorForbidden,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/review-moderation/{reviewId}',
    tags: ['Platform'],
    summary: 'Detalhe de uma avaliação para a moderação',
    description:
      'Aceita o id de qualquer avaliação do grupo e devolve o grupo da visita a partir da avaliação da imobiliária. ' +
      'Traz o nome de quem avaliou (só a moderação vê), o comentário inteiro com os motivos do filtro, a origem (visita ou contrato, com a situação dela em source.status), ' +
      'a resposta, a contestação, as denúncias agrupadas por motivo e o histórico de decisões da avaliação principal, e as ações possíveis para o grupo. ' +
      'group traz cada avaliação do grupo com a própria resposta, contestação, denúncias, decisões e as ações sobre a resposta dela.',
    security: [{ bearerAuth: [] }],
    request: { params: reviewModerationParamsSchema },
    responses: {
      200: json(reviewModerationDetailSchema, 'Detalhe da avaliação.'),
      400: { description: 'Identificador inválido.', ...errorContent },
      401: unauthorized,
      403: moderatorForbidden,
      404: {
        description:
          'Avaliação inexistente, de prestador ou oculta junto com a visita (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/review-moderation/{reviewId}/decisions',
    tags: ['Platform'],
    summary: 'Registra a decisão da moderação',
    description:
      'APPROVE publica uma avaliação segurada; KEEP mantém no ar e recusa a contestação e as denúncias; HIDE_COMMENT oculta só o comentário (a nota continua na média); ' +
      'REMOVE tira a avaliação do perfil e da média; APPROVE_REPLY e REMOVE_REPLY decidem a resposta segurada. APPROVE, KEEP e APPROVE_REPLY exigem o motivo NO_VIOLATION; as demais, um motivo de violação. ' +
      'APPROVE, KEEP, HIDE_COMMENT e REMOVE valem para o grupo da visita inteiro (imobiliária e corretor); HIDE_COMMENT e REMOVE também tiram a resposta que aguardava moderação. ' +
      'APPROVE_REPLY e REMOVE_REPLY valem só para a resposta da avaliação do reviewId. ' +
      'Na mesma transação: grava uma decisão por avaliação com o moderador e a data, muda o estado, fecha as contestações e resolve as denúncias; se qualquer avaliação do grupo mudou desde a leitura, nada é gravado. ' +
      'Depois avisa quem avaliou uma vez, cada avaliado que passa a ver a avaliação pela primeira vez e quem contestou.',
    security: [{ bearerAuth: [] }],
    request: {
      params: reviewModerationParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: reviewModerationDecisionRequestSchema } },
      },
    },
    responses: {
      201: json(reviewModerationDecisionResponseSchema, 'Decisão registrada.'),
      400: {
        description:
          'Corpo inválido ou motivo incompatível com a ação (reviewModerationReasonMismatch).',
        ...errorContent,
      },
      401: unauthorized,
      403: moderatorForbidden,
      404: {
        description:
          'Avaliação inexistente, de prestador ou oculta junto com a visita (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
      409: {
        description:
          'Ação que não vale no estado atual do grupo (REVIEW_NOTHING_TO_MODERATE) ou outro moderador mudou alguma avaliação do grupo antes (REVIEW_MODERATION_CONFLICT).',
        ...errorContent,
      },
    },
  })
}
