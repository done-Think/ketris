import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { registerPropertyHistoryOpenApi } from './openapi-history'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'
import { sanitizedImageUploadDescription } from '@server/shared/config/uploaded-images'
import { imageUploadSizeResponses } from '@server/shared/http/image-upload-responses'

import {
  propertyOwnersQuerySchema,
  createPropertyRequestSchema,
  listPropertiesQuerySchema,
  updatePropertyRequestSchema,
} from './schemas/property-input.schema'
import {
  propertiesResponseSchema,
  propertyOwnersResponseSchema,
  propertyBrokersResponseSchema,
  propertyMediaUploadRequestSchema,
  propertyMediaUploadResponseSchema,
  propertyMediaKeyParamsSchema,
  propertyMediaBinarySchema,
  propertyIdParamsSchema,
  propertyResponseSchema,
  propertySaveResponseSchema,
} from './schemas/property.schema'

export function registerPropertiesOpenApi(registry: OpenAPIRegistry): void {
  registerPropertyHistoryOpenApi(registry)
  registry.registerPath({
    method: 'get',
    path: '/properties/brokers',
    tags: ['Properties'],
    summary: 'Lists active approved brokers in the agency for property access grants',
    security: [{ bearerAuth: [] }],
    request: { query: propertyOwnersQuerySchema },
    responses: {
      200: {
        description: 'Brokers selectable by the agency manager.',
        content: { 'application/json': { schema: propertyBrokersResponseSchema } },
      },
      401: {
        description: 'Unauthenticated.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Agency management required.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/properties/owners',
    tags: ['Properties'],
    summary: 'Lista proprietários ativos do mesmo tenant',
    security: [{ bearerAuth: [] }],
    request: { query: propertyOwnersQuerySchema },
    responses: {
      200: {
        description:
          'Usuários PROPERTY_OWNER ativos do tenant, disponíveis à equipe da imobiliária.',
        content: { 'application/json': { schema: propertyOwnersResponseSchema } },
      },
      401: {
        description: 'Não autenticado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Papel sem permissão para listar proprietários.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/properties',
    tags: ['Properties'],
    summary: 'Lista imóveis do tenant autenticado',
    description:
      'RENTER consulta somente imóveis com contrato ACTIVE e vínculo explícito de RENTER ao seu usuário, inclusive de outras imobiliárias quando a conta está no tenant compartilhado de locatários (contrato e imóvel da mesma imobiliária), independentemente do status do anúncio. Na listagem, `media` traz só a capa (a mídia de menor posição); a galeria completa vem em GET /properties/{id}.',
    security: [{ bearerAuth: [] }],
    request: { query: listPropertiesQuerySchema },
    responses: {
      200: {
        description: 'Lista de imóveis do tenant.',
        content: { 'application/json': { schema: propertiesResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/properties',
    tags: ['Properties'],
    summary: 'Cria imóvel em rascunho para o tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: createPropertyRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Imóvel criado.',
        content: { 'application/json': { schema: propertySaveResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'A conta atingiu o limite de imóveis de um plano sem excedente (`PLAN_LIMIT_REACHED`) ou o teste grátis venceu (`TRIAL_EXPIRED`).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/properties/{id}',
    tags: ['Properties'],
    summary: 'Consulta imóvel do tenant autenticado',
    description:
      'RENTER tem acesso somente de leitura aos imóveis dos próprios contratos ATIVOS. Imóveis sem vínculo autorizado retornam 404.',
    security: [{ bearerAuth: [] }],
    request: { params: propertyIdParamsSchema },
    responses: {
      200: {
        description: 'Imóvel encontrado.',
        content: { 'application/json': { schema: propertyResponseSchema } },
      },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/properties/{id}',
    tags: ['Properties'],
    summary: 'Atualiza imóvel do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: {
      params: propertyIdParamsSchema,
      body: { content: { 'application/json': { schema: updatePropertyRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Imóvel atualizado.',
        content: { 'application/json': { schema: propertySaveResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/properties/{id}',
    tags: ['Properties'],
    summary: 'Inativa imóvel do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: { params: propertyIdParamsSchema },
    responses: {
      204: { description: 'Imóvel inativado. Dados, mídias e vínculos preservados.' },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/properties/{id}/publish',
    tags: ['Properties'],
    summary: 'Publica imóvel completo do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: { params: propertyIdParamsSchema },
    responses: {
      200: {
        description: 'Imóvel publicado.',
        content: { 'application/json': { schema: propertyResponseSchema } },
      },
      400: {
        description: 'Imóvel incompleto para publicação.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      402: {
        description:
          'A conta não está ativa nem em teste grátis (`SUBSCRIPTION_REQUIRED`). O imóvel continua em ' +
          'rascunho. Só é checado depois das permissões e dos campos obrigatórios.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'Só imóveis em rascunho ou inativos podem ser publicados (`PROPERTY_PUBLISH_STATUS_NOT_ALLOWED`): ' +
          'alugado, vendido ou já publicado não muda de status por aqui. Republicar um imóvel inativo ' +
          'com a conta no limite de imóveis de um plano sem excedente devolve `PLAN_LIMIT_REACHED`; com o ' +
          'teste grátis vencido, publicar qualquer imóvel devolve `TRIAL_EXPIRED`.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/properties/{id}/unpublish',
    tags: ['Properties'],
    summary: 'Despublica imóvel do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: { params: propertyIdParamsSchema },
    responses: {
      200: {
        description: 'Imóvel despublicado.',
        content: { 'application/json': { schema: propertyResponseSchema } },
      },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/properties/media',
    tags: ['Properties'],
    summary: 'Envia uma imagem de imóvel',
    description:
      'Disponível para a equipe da imobiliária e proprietários. Aceita JPEG, PNG e WebP até 8 MiB. ' +
      sanitizedImageUploadDescription,
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        required: true,
        content: { 'multipart/form-data': { schema: propertyMediaUploadRequestSchema } },
      },
    },
    responses: {
      ...imageUploadSizeResponses,
      201: {
        description: 'Imagem enviada.',
        content: { 'application/json': { schema: propertyMediaUploadResponseSchema } },
      },
      400: {
        description:
          'Arquivo ausente, vazio, muito grande, com formato não suportado ou com conteúdo que não é uma imagem válida.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Papel sem permissão para gerenciar imóveis.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      503: {
        description:
          'Serviço de imagens indisponível (PROPERTY_MEDIA_STORAGE_UNAVAILABLE) ou falha temporária ao processar a imagem (IMAGE_PROCESSING_UNAVAILABLE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/properties/media/{key}',
    tags: ['Properties'],
    summary: 'Consulta uma imagem pública de imóvel',
    description:
      'Serve somente chaves sob properties/. Outros prefixos e segmentos inválidos retornam 404 antes da consulta ao armazenamento.',
    security: [],
    request: { params: propertyMediaKeyParamsSchema },
    responses: {
      200: {
        description:
          'Conteúdo binário com cache público imutável por um ano. Responde com X-Content-Type-Options: nosniff e Content-Security-Policy com sandbox.',
        content: {
          'image/jpeg': { schema: propertyMediaBinarySchema },
          'image/png': { schema: propertyMediaBinarySchema },
          'image/webp': { schema: propertyMediaBinarySchema },
          'application/octet-stream': { schema: propertyMediaBinarySchema },
        },
      },
      404: { description: 'Imagem inexistente ou chave fora do escopo permitido.' },
      503: {
        description: 'Serviço de imagens indisponível (PROPERTY_MEDIA_STORAGE_UNAVAILABLE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
