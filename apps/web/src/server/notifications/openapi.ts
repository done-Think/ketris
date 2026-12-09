import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  markNotificationsReadRequestSchema,
  notificationPreferenceSchema,
  notificationPreferencesResponseSchema,
  notificationsResponseSchema,
} from './schemas/notification.schema'

const unauthorized = {
  description: 'Autenticação necessária.',
  content: { 'application/json': { schema: errorResponseSchema } },
}

export function registerNotificationsOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/notifications',
    tags: ['Notificações'],
    summary: 'Lista os avisos mais recentes de quem está autenticado',
    description:
      'Devolve até 30 avisos, do mais novo para o mais antigo, e o total de avisos não lidos.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Avisos e total de não lidos.',
        content: { 'application/json': { schema: notificationsResponseSchema } },
      },
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/notifications/read',
    tags: ['Notificações'],
    summary: 'Marca avisos como lidos',
    description: 'Use `ids: "all"` para marcar todos. Só afeta os avisos de quem está autenticado.',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: { 'application/json': { schema: markNotificationsReadRequestSchema } },
      },
    },
    responses: {
      204: { description: 'Avisos marcados como lidos.' },
      400: {
        description: 'Corpo inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/notifications/preferences',
    tags: ['Notificações'],
    summary: 'Lista as preferências de aviso por tipo e canal',
    description: 'Todo tipo é listado; sem escolha salva, o sino e o e-mail ficam ligados.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Preferências por tipo de aviso.',
        content: { 'application/json': { schema: notificationPreferencesResponseSchema } },
      },
      401: unauthorized,
    },
  })

  registry.registerPath({
    method: 'put',
    path: '/notifications/preferences',
    tags: ['Notificações'],
    summary: 'Liga ou desliga o sino e o e-mail de um tipo de aviso',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: notificationPreferenceSchema } } },
    },
    responses: {
      200: {
        description: 'Preferência salva.',
        content: { 'application/json': { schema: notificationPreferenceSchema } },
      },
      400: {
        description: 'Corpo inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: unauthorized,
    },
  })
}
