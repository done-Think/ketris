import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { registerMaintenanceAttachmentsOpenApi } from './openapi-attachments'
import { registerMaintenanceProvidersOpenApi } from './openapi-providers'
import { registerMaintenanceReviewsOpenApi } from './openapi-reviews'
import {
  maintenanceAttachmentResponseSchema,
  maintenanceAttachmentUploadSchema,
  resolveMaintenanceTicketRequestSchema,
} from './schemas/maintenance-attachment.schema'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'
import { sanitizedImageUploadDescription } from '@server/shared/config/uploaded-images'
import {
  imageProcessingUnavailableResponses,
  imageUploadSizeResponses,
} from '@server/shared/http/image-upload-responses'

import {
  addMaintenanceTicketNoteRequestSchema,
  createMaintenanceTicketRequestSchema,
  listMaintenanceTicketsQuerySchema,
  maintenanceActionSchema,
  maintenanceLinksSchema,
  updateMaintenanceTicketRequestSchema,
} from './schemas/maintenance-ticket-input.schema'
import {
  maintenanceActivitiesResponseSchema,
  maintenanceActivityResponseSchema,
  maintenanceOptionsSchema,
  maintenanceTicketIdParamsSchema,
  maintenanceTicketResponseSchema,
  maintenanceTicketsResponseSchema,
} from './schemas/maintenance-ticket.schema'

export function registerMaintenanceOpenApi(registry: OpenAPIRegistry): void {
  registerMaintenanceProvidersOpenApi(registry)
  registerMaintenanceAttachmentsOpenApi(registry)
  registerMaintenanceReviewsOpenApi(registry)
  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets/{id}/attachments',
    tags: ['Maintenance'],
    summary: 'Envia imagem privada para um chamado autorizado',
    description:
      'Compatibilidade multipart: um arquivo JPEG, PNG ou WebP no campo file. Na Vercel, prefira /attachments/upload e /attachments/complete para suportar o limite completo de 8 MB sem atravessar o limite de corpo da função. Exige collaborate; a leitura é autenticada por chamado e sem cache público. ' +
      sanitizedImageUploadDescription,
    security: [{ bearerAuth: [] }],
    request: {
      params: maintenanceTicketIdParamsSchema,
      body: { content: { 'multipart/form-data': { schema: maintenanceAttachmentUploadSchema } } },
    },
    responses: {
      ...imageUploadSizeResponses,
      ...imageProcessingUnavailableResponses,
      201: {
        description: 'Anexo e atividade registrados.',
        content: { 'application/json': { schema: maintenanceAttachmentResponseSchema } },
      },
      400: {
        description:
          'Arquivo inválido, vazio, acima do limite ou com conteúdo que não é uma imagem JPEG, PNG ou WebP válida e estática.',
      },
      404: { description: 'Chamado fora do escopo.' },
      409: { description: 'Chamado encerrado, arquivado ou alterado.' },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/maintenance/options',
    tags: ['Maintenance'],
    summary: 'Contratos permitidos e usuarios para administracao',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Opcoes limitadas ao usuario autenticado.',
        content: { 'application/json': { schema: maintenanceOptionsSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/maintenance/links',
    tags: ['Maintenance'],
    summary: 'Admin regulariza vinculos explicitos de proprietario e locatario',
    description:
      'O ADMIN do tenant do contrato confirma o vínculo. A parte deve ser RENTER e o usuário RENTER ativo deve ter o mesmo e-mail normalizado, inclusive no tenant compartilhado. O mesmo vínculo é idempotente; outro usuário não pode substituí-lo. O vínculo do chamado ao contrato é uma operação separada. Registros antigos não são vinculados automaticamente.',
    security: [{ bearerAuth: [] }],
    request: { body: { content: { 'application/json': { schema: maintenanceLinksSchema } } } },
    responses: {
      204: { description: 'Vinculos regularizados e auditados.' },
      403: { description: 'Somente admin do tenant.' },
      404: { description: 'Parte locatária ou conta RENTER ativa não encontrada.' },
      409: {
        description:
          'E-mail divergente, vínculo existente com outro usuário ou alteração concorrente.',
      },
      400: {
        description: 'Corpo ou parâmetros inválidos (falha de validação).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets/{id}/actions',
    tags: ['Maintenance'],
    summary: 'Executa transicoes, atribuicoes, troca de prestador e restauracao autorizadas',
    description:
      'linkContract: somente ADMIN do tenant associa explicitamente o chamado a um contrato do mesmo imovel, inclusive encerrados e arquivados, preservando seu ciclo de vida e registrando a alteracao no historico. RENTER vinculado ao contrato pode finalizar chamados ativos e nao arquivados com action=finish, marcando RESOLVED diretamente e registrando autor e data. Pode reabrir chamados RESOLVED com status OPEN e reason obrigatorio. A acao schedule exige prestador definido e scheduledAt com data, hora e fuso; permite agendar ou reagendar sem editar os demais campos e registra as datas e o prestador no historico. As permissoes existentes da equipe permanecem.',
    security: [{ bearerAuth: [] }],
    request: {
      params: maintenanceTicketIdParamsSchema,
      body: { content: { 'application/json': { schema: maintenanceActionSchema } } },
    },
    responses: {
      200: {
        description: 'Acao e historico gravados juntos.',
        content: { 'application/json': { schema: maintenanceTicketResponseSchema } },
      },
      403: { description: 'Acao nao permitida.' },
      404: { description: 'Chamado fora do escopo.' },
      409: { description: 'Estado invalido ou alteracao concorrente.' },
      400: {
        description: 'Corpo ou parâmetros inválidos (falha de validação).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/maintenance/tickets',
    tags: ['Maintenance'],
    summary: 'Lista chamados de manutenção do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: { query: listMaintenanceTicketsQuerySchema },
    responses: {
      200: {
        description: 'Lista de chamados do tenant.',
        content: { 'application/json': { schema: maintenanceTicketsResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets',
    tags: ['Maintenance'],
    summary: 'Abre um novo chamado de manutenção para um imóvel do tenant',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: createMaintenanceTicketRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Chamado criado.',
        content: { 'application/json': { schema: maintenanceTicketResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Imóvel não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/maintenance/tickets/{id}',
    tags: ['Maintenance'],
    summary: 'Consulta um chamado de manutenção do tenant autenticado',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema },
    responses: {
      200: {
        description: 'Chamado encontrado.',
        content: { 'application/json': { schema: maintenanceTicketResponseSchema } },
      },
      404: {
        description: 'Chamado não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/maintenance/tickets/{id}',
    tags: ['Maintenance'],
    summary: 'Atualiza dados de um chamado de manutenção',
    security: [{ bearerAuth: [] }],
    request: {
      params: maintenanceTicketIdParamsSchema,
      body: { content: { 'application/json': { schema: updateMaintenanceTicketRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Chamado atualizado.',
        content: { 'application/json': { schema: maintenanceTicketResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Chamado ou imóvel não encontrados neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/maintenance/tickets/{id}',
    tags: ['Maintenance'],
    summary: 'Exclui um chamado de manutenção',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema },
    responses: {
      204: { description: 'Chamado arquivado sem remover dados; somente admin.' },
      404: {
        description: 'Chamado não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets/{id}/resolve',
    tags: ['Maintenance'],
    summary: 'Conclui atendimento e solicita confirmacao da resolucao',
    description:
      'Atalho para a ação complete. Não exige corpo; quando enviado, o JSON deve ser um objeto vazio. As permissões e a confirmação seguem o mesmo fluxo de /actions.',
    security: [{ bearerAuth: [] }],
    request: {
      params: maintenanceTicketIdParamsSchema,
      body: {
        required: false,
        content: { 'application/json': { schema: resolveMaintenanceTicketRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Chamado aguardando confirmacao.',
        content: { 'application/json': { schema: maintenanceTicketResponseSchema } },
      },
      404: {
        description: 'Chamado não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'Chamado já está resolvido ou fechado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/maintenance/tickets/{id}/notes',
    tags: ['Maintenance'],
    summary: 'Adiciona uma mensagem/nota à linha do tempo do chamado',
    description:
      'Requer a permissao comment. RENTER vinculado pode acrescentar notas em chamados RESOLVED sem alterar os dados originais ou a resolucao. Isso nao libera anexos, que dependem de collaborate.',
    security: [{ bearerAuth: [] }],
    request: {
      params: maintenanceTicketIdParamsSchema,
      body: { content: { 'application/json': { schema: addMaintenanceTicketNoteRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Nota registrada.',
        content: { 'application/json': { schema: maintenanceActivityResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Chamado não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/maintenance/tickets/{id}/activities',
    tags: ['Maintenance'],
    summary: 'Lista a linha do tempo de um chamado de manutenção',
    security: [{ bearerAuth: [] }],
    request: { params: maintenanceTicketIdParamsSchema },
    responses: {
      200: {
        description: 'Linha do tempo do chamado.',
        content: { 'application/json': { schema: maintenanceActivitiesResponseSchema } },
      },
      404: {
        description: 'Chamado não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
