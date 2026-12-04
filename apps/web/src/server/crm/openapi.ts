import { registerInteractionOpenApi } from './interaction.openapi'
import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'
import { listLeadsQuerySchema } from './schemas/lead.schema'
import {
  crmPropertyPageSchema,
  crmPropertyQuerySchema,
  crmPropertyResponseSchema,
} from './schemas/property.schema'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  activityResponseSchema,
  createActivityRequestSchema,
  listActivitiesResponseSchema,
} from './schemas/activity.schema'
import {
  contactResponseSchema,
  createContactRequestSchema,
  listContactsQuerySchema,
  listContactsResponseSchema,
  patchContactRequestSchema,
} from './schemas/contact.schema'
import {
  convertLeadRequestSchema,
  convertLeadResponseSchema,
  createLeadRequestSchema,
  leadResponseSchema,
  listLeadsResponseSchema,
  patchLeadRequestSchema,
} from './schemas/lead.schema'
import {
  assignOpportunityResponsibleRequestSchema,
  listOpportunityResponsiblesResponseSchema,
  createOpportunityRequestSchema,
  deleteOpportunityQuerySchema,
  listOpportunitiesQuerySchema,
  listOpportunitiesResponseSchema,
  opportunityResponseSchema,
  patchOpportunityRequestSchema,
} from './schemas/opportunity.schema'
import {
  respondOpportunityRequestSchema,
  respondOpportunityResponseSchema,
} from './schemas/respond-opportunity.schema'

const opportunityIdParamsSchema = z.object({
  id: z.string().openapi({
    description: 'ID da oportunidade.',
    example: 'clx1y2z3a0000abcd1234efgh',
  }),
})

const contactIdParamsSchema = z.object({
  id: z.string().openapi({ description: 'ID do contato.', example: 'clx1y2z3a0000abcd1234efgh' }),
})

const leadIdParamsSchema = z.object({
  id: z.string().openapi({ description: 'ID do lead.', example: 'clx1y2z3a0000abcd1234efgh' }),
})

export function registerCrmOpenApi(registry: OpenAPIRegistry): void {
  registerInteractionOpenApi(registry)
  registry.registerPath({
    method: 'get',
    path: '/crm/responsibles',
    tags: ['CRM'],
    summary: 'Lista quem pode ser responsável por uma oportunidade',
    description:
      'Requer autenticação (Bearer). Só o OWNER consulta. Traz a equipe ativa do tenant ' +
      '(OWNER e AGENT com vínculo aprovado e sem convite pendente).',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Equipe ativa, em ordem alfabética.',
        content: { 'application/json': { schema: listOpportunityResponsiblesResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator não é OWNER.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'put',
    path: '/crm/opportunities/{id}/responsible',
    tags: ['CRM'],
    summary: 'Troca o responsável pela oportunidade',
    description:
      'Requer autenticação (Bearer). Só o OWNER troca. O novo responsável precisa estar ativo na ' +
      'equipe; a troca fica na timeline (RESPONSIBLE_CHANGED) e na auditoria. O AGENT passa a ver ' +
      'só as oportunidades em que é o responsável.',
    security: [{ bearerAuth: [] }],
    request: {
      params: opportunityIdParamsSchema,
      body: {
        content: { 'application/json': { schema: assignOpportunityResponsibleRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Oportunidade com o novo responsável.',
        content: { 'application/json': { schema: opportunityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator não é OWNER.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      422: {
        description: 'O responsável escolhido não está ativo na equipe.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/opportunities',
    tags: ['CRM'],
    summary: 'Lista uma página das oportunidades autorizadas do tenant',
    description:
      'Requer autenticação (Bearer). Retorna apenas as oportunidades do próprio tenant do ator. Por ' +
      'padrão exclui as arquivadas (soft delete); use includeArchived=true para incluí-las. Filtra ' +
      'por status e/ou por contato vinculado. Quando o ator tem papel AGENT, a listagem é restrita ' +
      'às oportunidades de imóveis dos quais o ator é responsável; gestores da imobiliária veem todo o tenant.',
    security: [{ bearerAuth: [] }],
    request: { query: listOpportunitiesQuerySchema },
    responses: {
      200: {
        description: 'Lista de oportunidades do tenant.',
        content: { 'application/json': { schema: listOpportunitiesResponseSchema } },
      },
      400: {
        description: 'Parâmetros de busca inválidos (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/opportunities',
    tags: ['CRM'],
    summary: 'Cria uma oportunidade manualmente',
    description:
      'Requer autenticação (Bearer). Para leads que chegam fora do formulário público do marketplace ' +
      '(ex.: telefone, WhatsApp). `propertyId` precisa pertencer ao tenant do ator (404 caso contrário); ' +
      'se `contactId` for informado, também precisa pertencer ao tenant. Nasce em DRAFT por padrão ' +
      '(prospecção) — pode nascer em SENT quando o corretor está registrando uma proposta já feita ' +
      'fora do sistema. Não aceita ACCEPTED/IN_NEGOTIATION/REJECTED como estado inicial: essas transições ' +
      'só acontecem através da timeline (PATCH ou /respond). Um ator com papel AGENT só pode criar ' +
      'oportunidades em imóveis dos quais é responsável (403 caso contrário); gestores da imobiliária podem ' +
      'usar qualquer imóvel do tenant.',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: createOpportunityRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Oportunidade criada.',
        content: { 'application/json': { schema: opportunityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator com papel AGENT tentando criar em um imóvel do qual não é responsável.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Imóvel ou contato informado não pertence a este tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/opportunities/{id}',
    tags: ['CRM'],
    summary: 'Consulta uma oportunidade do tenant autenticado',
    description:
      'Requer autenticação (Bearer). Uma oportunidade de outro tenant responde 404 (opaco), igual a ' +
      'um id inexistente — nunca revela se o registro existe em outro tenant. O mesmo 404 opaco vale ' +
      'para um ator AGENT consultando uma oportunidade de imóvel do qual não é responsável.',
    security: [{ bearerAuth: [] }],
    request: { params: opportunityIdParamsSchema },
    responses: {
      200: {
        description: 'Oportunidade encontrada.',
        content: { 'application/json': { schema: opportunityResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/crm/opportunities/{id}',
    tags: ['CRM'],
    summary: 'Atualiza parcialmente uma oportunidade',
    description:
      'Requer autenticação (Bearer). Atualiza apenas os campos informados; ao menos um campo deve ' +
      'ser enviado. Aplica a máquina de estados do CRM e preserva campos omitidos. Quando há contato vinculado, as alterações do interessado também atualizam o cadastro e as demais oportunidades vinculadas.',
    security: [{ bearerAuth: [] }],
    request: {
      params: opportunityIdParamsSchema,
      body: { content: { 'application/json': { schema: patchOpportunityRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Oportunidade atualizada.',
        content: { 'application/json': { schema: opportunityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'Transição de status inválida para o funil (INVALID_STATUS_TRANSITION) ou o status mudou ' +
          'depois de lido, por outra edição ao mesmo tempo (OPPORTUNITY_STATUS_CHANGED).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/crm/opportunities/{id}',
    tags: ['CRM'],
    summary: 'Arquiva (soft delete) ou exclui permanentemente uma oportunidade',
    description:
      'Requer autenticação (Bearer). Por padrão faz soft delete (marca arquivadaEm e retorna a ' +
      'oportunidade arquivada, 200). Com permanent=true, remove o registro do banco definitivamente ' +
      '(204).',
    security: [{ bearerAuth: [] }],
    request: { params: opportunityIdParamsSchema, query: deleteOpportunityQuerySchema },
    responses: {
      200: {
        description: 'Oportunidade arquivada (soft delete).',
        content: { 'application/json': { schema: opportunityResponseSchema } },
      },
      204: {
        description: 'Oportunidade excluída permanentemente (permanent=true).',
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/opportunities/{id}/respond',
    tags: ['CRM'],
    summary: 'Responde a uma proposta: aceitar, recusar ou pedir mais informações',
    description:
      'Requer autenticação (Bearer). É a decisão do corretor sobre a proposta recebida e segue as ' +
      'mesmas transições do PATCH. SENT e IN_NEGOTIATION aceitam qualquer ação; REJECTED só aceita ' +
      'REQUEST_INFORMATION, que reabre a negociação (DRAFT ainda não foi enviada; ACCEPTED já teve ' +
      'desfecho e é pré-requisito para o Contrato). A resposta é registrada na timeline da ' +
      'oportunidade como uma atividade PROPOSAL_ANSWERED.',
    security: [{ bearerAuth: [] }],
    request: {
      params: opportunityIdParamsSchema,
      body: { content: { 'application/json': { schema: respondOpportunityRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Oportunidade respondida — novo status e a atividade registrada na timeline.',
        content: { 'application/json': { schema: respondOpportunityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'A oportunidade não está num status respondível (DRAFT ou ACCEPTED: OPPORTUNITY_NOT_ANSWERABLE) ' +
          'ou a ação levaria a uma transição inválida (ex.: ACCEPT ou REJECT numa REJECTED: ' +
          'INVALID_STATUS_TRANSITION).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/opportunities/{id}/activities',
    tags: ['CRM'],
    summary: 'Lista a timeline de atividades de uma oportunidade',
    description:
      'Requer autenticação (Bearer). Ordem mais recente primeiro. Inclui notas manuais, mudanças de ' +
      'status e respostas a propostas.',
    security: [{ bearerAuth: [] }],
    request: { params: opportunityIdParamsSchema },
    responses: {
      200: {
        description: 'Timeline da oportunidade.',
        content: { 'application/json': { schema: listActivitiesResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/opportunities/{id}/activities',
    tags: ['CRM'],
    summary: 'Adiciona uma nota manual à timeline da oportunidade',
    description: 'Requer autenticação (Bearer).',
    security: [{ bearerAuth: [] }],
    request: {
      params: opportunityIdParamsSchema,
      body: { content: { 'application/json': { schema: createActivityRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Nota registrada na timeline.',
        content: { 'application/json': { schema: activityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Oportunidade não encontrada neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/contacts',
    tags: ['CRM'],
    summary: 'Lista uma página dos contatos autorizados do tenant',
    description:
      'Requer autenticação (Bearer). Cada contato traz `propertyCount`: quantas oportunidades ativas ' +
      'estão vinculadas a ele (contagem sempre do tenant inteiro, não recortada por corretor). Aceita ' +
      'filtro por tipo e busca textual por nome/e-mail. Quando o ator tem papel AGENT, a listagem é ' +
      'restrita aos contatos com pelo menos uma oportunidade em imóvel do qual o ator é responsável; ' +
      'gestores da imobiliária veem todo o tenant.',
    security: [{ bearerAuth: [] }],
    request: { query: listContactsQuerySchema },
    responses: {
      200: {
        description: 'Lista de contatos do tenant.',
        content: { 'application/json': { schema: listContactsResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/contacts',
    tags: ['CRM'],
    summary: 'Cria um contato no tenant autenticado',
    description:
      'Requer autenticação (Bearer). E-mail é único por tenant — tentar criar com um e-mail já ' +
      'usado responde 409.',
    security: [{ bearerAuth: [] }],
    request: { body: { content: { 'application/json': { schema: createContactRequestSchema } } } },
    responses: {
      201: {
        description: 'Contato criado.',
        content: { 'application/json': { schema: contactResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'Já existe um contato com este e-mail neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/contacts/{id}',
    tags: ['CRM'],
    summary: 'Consulta um contato do tenant autenticado',
    description:
      'Requer autenticação (Bearer). Um ator AGENT recebe 404 opaco para um contato sem nenhuma ' +
      'oportunidade em imóvel do qual é responsável.',
    security: [{ bearerAuth: [] }],
    request: { params: contactIdParamsSchema },
    responses: {
      200: {
        description: 'Contato encontrado.',
        content: { 'application/json': { schema: contactResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Contato não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/crm/contacts/{id}',
    tags: ['CRM'],
    summary: 'Atualiza parcialmente um contato',
    description:
      'Requer autenticação (Bearer). Atualiza apenas os campos informados; ao menos um campo deve ' +
      'ser enviado. Trocar o e-mail para um já usado por outro contato do mesmo tenant responde 409.',
    security: [{ bearerAuth: [] }],
    request: {
      params: contactIdParamsSchema,
      body: { content: { 'application/json': { schema: patchContactRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Contato atualizado.',
        content: { 'application/json': { schema: contactResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Contato não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'Já existe outro contato com este e-mail neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/crm/contacts/{id}',
    tags: ['CRM'],
    summary: 'Arquiva (soft delete) um contato',
    description:
      'Requer autenticação (Bearer). Contato arquivado some das listagens padrão, mas suas ' +
      'oportunidades vinculadas continuam intactas.',
    security: [{ bearerAuth: [] }],
    request: { params: contactIdParamsSchema },
    responses: {
      200: {
        description: 'Contato arquivado.',
        content: { 'application/json': { schema: contactResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Contato não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/leads',
    tags: ['CRM'],
    summary: 'Lista os leads do tenant autenticado',
    description:
      'Requer autenticação (Bearer). Um lead é um contato bruto, ainda sem imóvel específico nem ' +
      'valor proposto — antes de virar uma Oportunidade formal. Quando o ator tem papel AGENT, a ' +
      'listagem é restrita aos leads dos quais o ator é responsável; gestores da imobiliária veem todo o tenant.',
    security: [{ bearerAuth: [] }],
    request: { query: listLeadsQuerySchema },
    responses: {
      200: {
        description: 'Lista de leads do tenant.',
        content: { 'application/json': { schema: listLeadsResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/leads',
    tags: ['CRM'],
    summary: 'Cria um lead no tenant autenticado',
    description:
      'Requer autenticação (Bearer). O ator autenticado vira o responsável pelo lead. Locatários ' +
      '(RENTER) não podem criar leads (403).',
    security: [{ bearerAuth: [] }],
    request: { body: { content: { 'application/json': { schema: createLeadRequestSchema } } } },
    responses: {
      201: {
        description: 'Lead criado, em estágio NEW.',
        content: { 'application/json': { schema: leadResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Ator com papel RENTER tentando criar um lead.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/crm/leads/{id}',
    tags: ['CRM'],
    summary: 'Consulta um lead do tenant autenticado',
    description:
      'Requer autenticação (Bearer). Um ator AGENT recebe 404 opaco para um lead do qual não é ' +
      'responsável — mesma regra de `properties`.',
    security: [{ bearerAuth: [] }],
    request: { params: leadIdParamsSchema },
    responses: {
      200: {
        description: 'Lead encontrado.',
        content: { 'application/json': { schema: leadResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Lead não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/crm/leads/{id}',
    tags: ['CRM'],
    summary: 'Atualiza o estágio ou as observações de um lead',
    description:
      'Requer autenticação (Bearer). Atualiza apenas os campos informados (`stage` e/ou `notes`); ' +
      'ao menos um deve ser enviado.',
    security: [{ bearerAuth: [] }],
    request: {
      params: leadIdParamsSchema,
      body: { content: { 'application/json': { schema: patchLeadRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Lead atualizado.',
        content: { 'application/json': { schema: leadResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Lead não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/crm/leads/{id}/convert',
    tags: ['CRM'],
    summary: 'Converte um lead numa Oportunidade formal',
    description:
      'Requer autenticação (Bearer). Cria uma Oportunidade em DRAFT a partir do lead (nome/e-mail/' +
      'telefone e observações são copiados), vinculando o imóvel e o valor informados — os dois dados ' +
      'que um lead ainda não tem. O lead passa para o estágio PROPOSAL e fica vinculado à oportunidade ' +
      'criada; não pode ser convertido de novo (409). `propertyId` precisa pertencer ao tenant do ator ' +
      '(404 caso contrário); um AGENT só pode converter usando um imóvel do qual é responsável (403).',
    security: [{ bearerAuth: [] }],
    request: {
      params: leadIdParamsSchema,
      body: { content: { 'application/json': { schema: convertLeadRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Lead convertido — retorna o lead atualizado e o id da nova oportunidade.',
        content: { 'application/json': { schema: convertLeadResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Ator com papel AGENT tentando converter usando um imóvel do qual não é responsável.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Lead ou imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'O lead já foi convertido em oportunidade.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/crm/properties',
    tags: ['CRM'],
    summary: 'Seleciona imóveis autorizados para negociação no CRM',
    description:
      'Requer equipe autenticada. Inclui imóveis publicados ou não; restringe o tenant e, para AGENT, o responsável pelo imóvel. Busca e paginação são feitas no servidor.',
    security: [{ bearerAuth: [] }],
    request: { query: crmPropertyQuerySchema },
    responses: {
      200: {
        description: 'Página de imóveis autorizados.',
        content: { 'application/json': { schema: crmPropertyPageSchema } },
      },
      400: {
        description: 'Consulta inválida.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Autenticação inválida.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Perfil sem acesso ao CRM.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/crm/properties/{id}',
    tags: ['CRM'],
    summary: 'Consulta o imóvel autorizado de uma oportunidade',
    description: 'Aplica as mesmas permissões da seleção de imóveis, inclusive aos não publicados.',
    security: [{ bearerAuth: [] }],
    request: { params: opportunityIdParamsSchema },
    responses: {
      200: {
        description: 'Detalhe autorizado do imóvel.',
        content: { 'application/json': { schema: crmPropertyResponseSchema } },
      },
      400: {
        description: 'Identificador inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Autenticação inválida.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Perfil sem acesso ao CRM.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Imóvel inexistente ou sem autorização.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
