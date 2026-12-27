import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import { contractIdParamsSchema } from './schemas/contract.schema'
import {
  contractReviewPromptsResponseSchema,
  contractReviewRequestSchema,
  contractReviewResponseSchema,
  contractReviewStatusSchema,
} from './schemas/contract-review.schema'

const errorContent = { content: { 'application/json': { schema: errorResponseSchema } } }

const contractNotFound = {
  description:
    'Contrato inexistente, de outra imobiliária ou fora do acesso de quem pede (CONTRACT_NOT_FOUND).',
  ...errorContent,
}

const rateLimited = {
  description: 'Mais de 20 avaliações ou edições na última hora (RATE_LIMIT_EXCEEDED).',
  ...errorContent,
}

const reviewBody = {
  required: true,
  content: { 'application/json': { schema: contractReviewRequestSchema } },
}

export function registerContractReviewsOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/contracts/review-prompts',
    tags: ['Contracts'],
    summary: 'Lista as avaliações da imobiliária que quem pede pode fazer agora',
    description:
      'Só para o inquilino (RENTER) e o proprietário (PROPERTY_OWNER) vinculados como locatário ou locador do contrato; os outros papéis recebem a lista vazia. ' +
      'Um item por contrato com período aberto e ainda não avaliado pela pessoa: a cada 6 meses do início do contrato ativo (S1, S2…) ou no encerramento (END). ' +
      'reviewableUntil é o fim do 30º dia depois da abertura do período, no fuso de São Paulo.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Convites abertos.',
        content: { 'application/json': { schema: contractReviewPromptsResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/contracts/{id}/review',
    tags: ['Contracts'],
    summary:
      'Mostra a avaliação da imobiliária que quem pede pode fazer ou já fez no período atual',
    description:
      'O período abre aos 6, 12, 18… meses do início do contrato ativo e no encerramento, que substitui o semestre aberto. ' +
      'Só o locatário e o locador com conta (RENTER ou PROPERTY_OWNER da imobiliária) avaliam: a equipe da imobiliária vinculada como parte recebe criteria vazio. ' +
      'criteria é a nota geral obrigatória (OVERALL); optionalCriteria são atendimento, agilidade na manutenção e clareza na cobrança e no repasse. ' +
      'canReview só é verdadeiro com o período aberto, sem avaliação da pessoa nele e até reviewableUntil.',
    security: [{ bearerAuth: [] }],
    request: { params: contractIdParamsSchema },
    responses: {
      200: {
        description: 'Situação da avaliação de quem pede.',
        content: { 'application/json': { schema: contractReviewStatusSchema } },
      },
      404: contractNotFound,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/contracts/{id}/review',
    tags: ['Contracts'],
    summary: 'Avalia a imobiliária no período aberto do contrato',
    description:
      'Nota geral obrigatória (OVERALL) e, se quiser, notas de atendimento (SERVICE), agilidade na manutenção (MAINTENANCE_SPEED) e clareza na cobrança e no repasse (BILLING_CLARITY), inteiras de 1 a 5, uma vez cada. ' +
      'Comentário opcional de até 1000 caracteres. Uma avaliação por pessoa, período e contrato; o perfil público mostra a nota e o comentário como de inquilino ou de proprietário, sem o nome. ' +
      'Comentário com telefone, e-mail, CPF, link ou palavrão deixa a avaliação inteira aguardando moderação (moderationStatus PENDING) e fora da média até a decisão.',
    security: [{ bearerAuth: [] }],
    request: { params: contractIdParamsSchema, body: reviewBody },
    responses: {
      201: {
        description: 'Avaliação gravada.',
        content: { 'application/json': { schema: contractReviewResponseSchema } },
      },
      400: {
        description:
          'Corpo inválido, nota fora de 1 a 5 (REVIEW_INVALID_SCORE), sem a nota geral ou com critério repetido (REVIEW_CRITERIA_MISMATCH) ou comentário longo (REVIEW_COMMENT_TOO_LONG).',
        ...errorContent,
      },
      403: {
        description:
          'Sem período aberto ou quem pede não é locatário nem locador com conta fora da equipe (REVIEW_NOT_ELIGIBLE).',
        ...errorContent,
      },
      404: contractNotFound,
      409: {
        description:
          'A pessoa já avaliou este período (REVIEW_ALREADY_EXISTS) ou o prazo de 30 dias terminou (REVIEW_WINDOW_CLOSED).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/contracts/{id}/review',
    tags: ['Contracts'],
    summary: 'Edita a própria avaliação da imobiliária no período atual',
    description:
      'Troca a nota geral, inclui ou tira os critérios opcionais e troca o comentário (sem comment, o comentário atual fica). Vale até o fim do 7º dia depois da avaliação, no fuso de São Paulo, enquanto a moderação não tiver decidido sobre ela e sem contestação aberta. canEdit diz se a edição ainda é possível. O comentário editado passa de novo pelo filtro.',
    security: [{ bearerAuth: [] }],
    request: { params: contractIdParamsSchema, body: reviewBody },
    responses: {
      200: {
        description: 'Avaliação editada.',
        content: { 'application/json': { schema: contractReviewResponseSchema } },
      },
      400: {
        description: 'Corpo inválido, nota fora de 1 a 5, sem a nota geral ou comentário longo.',
        ...errorContent,
      },
      404: {
        description:
          'Contrato fora do acesso (CONTRACT_NOT_FOUND) ou a pessoa ainda não avaliou o período atual (REVIEW_NOT_FOUND).',
        ...errorContent,
      },
      409: {
        description:
          'O prazo de 7 dias para editar terminou (REVIEW_EDIT_WINDOW_CLOSED), a moderação já decidiu sobre a avaliação ou há contestação aberta sobre ela (REVIEW_LOCKED_BY_MODERATION).',
        ...errorContent,
      },
      429: rateLimited,
    },
  })
}
