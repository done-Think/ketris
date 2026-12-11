import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'
import { z } from 'zod'
import {
  acknowledgeInspectionRequestSchema,
  completeInspectionResponseSchema,
  contractIdParamsSchema,
  contractInspectionsResponseSchema,
  createInspectionRequestSchema,
  inspectionIdParamsSchema,
  inspectionItemParamsSchema,
  inspectionItemRequestSchema,
  inspectionItemSchema,
  inspectionPhotoParamsSchema,
  inspectionPhotoSchema,
  inspectionSchema,
  updateInspectionRequestSchema,
} from './schemas/inspection.schema'

export function registerInspectionsOpenApi(registry: OpenAPIRegistry): void {
  const error = (description: string) => ({
    description,
    content: { 'application/json': { schema: errorResponseSchema } },
  })
  const errors = {
    400: error('Entrada inválida.'),
    401: error('Autenticação ausente ou inválida.'),
    403: error('O perfil não pode executar esta ação.'),
    404: error('Contrato ou vistoria não encontrados no escopo autorizado.'),
    409: error('O estado da vistoria ou do contrato impede a operação.'),
    422: error('Dados da vistoria inválidos.'),
  }
  const json = <T extends z.ZodType>(schema: T) => ({
    required: true,
    content: { 'application/json': { schema } },
  })
  const security = [{ bearerAuth: [] }]
  const tags = ['Inspections']
  const noContent = { 204: { description: 'Operação concluída.' } }

  registry.registerPath({
    method: 'get',
    path: '/contracts/{id}/inspections',
    tags,
    summary: 'Lista as vistorias do contrato e a comparação entrada x saída',
    security,
    request: { params: contractIdParamsSchema },
    responses: {
      ...errors,
      200: {
        description: 'Vistorias, diferenças e permissões do usuário.',
        content: { 'application/json': { schema: contractInspectionsResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/contracts/{id}/inspections',
    tags,
    summary: 'Abre a vistoria de entrada ou de saída do contrato',
    security,
    request: { params: contractIdParamsSchema, body: json(createInspectionRequestSchema) },
    responses: {
      ...errors,
      201: {
        description: 'Vistoria criada.',
        content: { 'application/json': { schema: inspectionSchema.pick({ id: true }) } },
      },
    },
  })
  registry.registerPath({
    method: 'patch',
    path: '/inspections/{id}',
    tags,
    summary: 'Atualiza as observações gerais da vistoria em rascunho',
    security,
    request: { params: inspectionIdParamsSchema, body: json(updateInspectionRequestSchema) },
    responses: { ...errors, ...noContent },
  })
  registry.registerPath({
    method: 'post',
    path: '/inspections/{id}/items',
    tags,
    summary: 'Registra um item (cômodo, estado e observações)',
    security,
    request: { params: inspectionIdParamsSchema, body: json(inspectionItemRequestSchema) },
    responses: {
      ...errors,
      201: {
        description: 'Item criado.',
        content: { 'application/json': { schema: inspectionItemSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'patch',
    path: '/inspections/{id}/items/{itemId}',
    tags,
    summary: 'Atualiza um item da vistoria em rascunho',
    security,
    request: { params: inspectionItemParamsSchema, body: json(inspectionItemRequestSchema) },
    responses: { ...errors, ...noContent },
  })
  registry.registerPath({
    method: 'delete',
    path: '/inspections/{id}/items/{itemId}',
    tags,
    summary: 'Remove um item e suas fotos da vistoria em rascunho',
    security,
    request: { params: inspectionItemParamsSchema },
    responses: { ...errors, ...noContent },
  })
  registry.registerPath({
    method: 'post',
    path: '/inspections/{id}/items/{itemId}/photos',
    tags,
    summary: 'Envia uma foto do item (multipart, campo file)',
    description:
      'Imagens JPEG, PNG ou WebP de até 8MB, até 6 por item. O app reduz a foto antes de enviar.',
    security,
    request: {
      params: inspectionItemParamsSchema,
      body: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: z.object({ file: z.string().openapi({ format: 'binary' }) }),
          },
        },
      },
    },
    responses: {
      ...errors,
      413: error('Foto acima do limite.'),
      201: {
        description: 'Foto registrada.',
        content: { 'application/json': { schema: inspectionPhotoSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'delete',
    path: '/inspections/{id}/items/{itemId}/photos/{photoId}',
    tags,
    summary: 'Remove uma foto da vistoria em rascunho',
    security,
    request: { params: inspectionPhotoParamsSchema },
    responses: { ...errors, ...noContent },
  })
  registry.registerPath({
    method: 'post',
    path: '/inspections/{id}/completion',
    tags,
    summary: 'Conclui a vistoria e anexa o laudo em PDF ao contrato',
    security,
    request: { params: inspectionIdParamsSchema },
    responses: {
      ...errors,
      200: {
        description: 'Vistoria concluída e laudo anexado.',
        content: { 'application/json': { schema: completeInspectionResponseSchema } },
      },
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/inspections/{id}/acknowledgement',
    tags,
    summary: 'Registra a ciência (de acordo ou discordância) de uma parte do contrato',
    security,
    request: { params: inspectionIdParamsSchema, body: json(acknowledgeInspectionRequestSchema) },
    responses: { ...errors, ...noContent },
  })
}
