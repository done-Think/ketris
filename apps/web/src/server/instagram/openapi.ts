import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'

import '@server/openapi/zod-extend'
import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import { instagramPublicationSchema, instagramRetrySchema } from './schemas/publication.schema'

const jsonError = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorResponseSchema } },
})

const forbidden = jsonError('Perfil sem acesso ao Instagram ou ao imóvel.')
const disabled = jsonError('INSTAGRAM_DISABLED: integração não configurada neste ambiente.')

export function registerInstagramOpenApi(registry: OpenAPIRegistry) {
  const publication = registry.register(
    'InstagramPublication',
    z.object({
      id: z.string(),
      propertyId: z.string(),
      accountId: z.string(),
      status: z.enum([
        'QUEUED',
        'PREPARING',
        'READY',
        'PUBLISHING',
        'VERIFYING',
        'PUBLISHED',
        'FAILED',
        'BLOCKED',
        'CANCELLED',
      ]),
      permalink: z.string().nullable(),
      errorCode: z.string().nullable(),
      createdAt: z.string().datetime(),
    }),
  )
  const connection = registry.register(
    'InstagramConnection',
    z.object({
      configured: z
        .boolean()
        .openapi({ description: 'false quando INSTAGRAM_ENABLED não está ativo.' }),
      connected: z.boolean(),
      accountId: z.string().optional(),
      username: z.string().optional(),
      expired: z.boolean().optional(),
      expiresAt: z.string().datetime().optional(),
    }),
  )
  const signedRequestBody = z.object({
    signed_request: z
      .string()
      .openapi({ description: 'Payload assinado pela Meta (HMAC-SHA256).' }),
  })
  const propertyParams = z.object({
    propertyId: z.string().min(1).openapi({ description: 'ID do imóvel.' }),
  })
  const publicationParams = z.object({
    id: z.string().min(1).openapi({ description: 'ID da publicação.' }),
  })
  const security = [{ bearerAuth: [] }]

  registry.registerPath({
    method: 'get',
    path: '/instagram/connection',
    tags: ['Instagram'],
    summary: 'Consulta a conexão pessoal do usuário com o Instagram',
    description:
      'Gestor, corretor ou proprietário. Nunca retorna o token da Meta. Com a integração desligada ' +
      'responde `configured: false`.',
    security,
    responses: {
      200: {
        description: 'Estado da conexão.',
        content: { 'application/json': { schema: connection } },
      },
      403: forbidden,
    },
  })
  registry.registerPath({
    method: 'delete',
    path: '/instagram/connection',
    tags: ['Instagram'],
    summary: 'Desconecta a conta e cancela trabalhos pendentes',
    description: 'Gestor, corretor ou proprietário. Idempotente.',
    security,
    responses: {
      200: {
        description: 'Conta desconectada.',
        content: { 'application/json': { schema: z.object({ connected: z.literal(false) }) } },
      },
      403: forbidden,
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/instagram/oauth/start',
    tags: ['Instagram'],
    summary: 'Inicia o Instagram Login',
    description:
      'Gestor, corretor ou proprietário. Emite o cookie seguro de estado e devolve a URL oficial de ' +
      'autorização da Meta.',
    security,
    responses: {
      200: {
        description: 'URL oficial de autorização.',
        content: {
          'application/json': { schema: z.object({ authorizationUrl: z.string().url() }) },
        },
      },
      403: forbidden,
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/instagram/properties/{propertyId}/publications',
    tags: ['Instagram'],
    summary: 'Lista as publicações do usuário para um imóvel',
    description: 'Gestor, corretor ou proprietário com acesso atual ao imóvel.',
    security,
    request: { params: propertyParams },
    responses: {
      200: {
        description: 'Publicações.',
        content: {
          'application/json': { schema: z.object({ publications: z.array(publication) }) },
        },
      },
      403: forbidden,
      404: jsonError('INSTAGRAM_PROPERTY_NOT_FOUND: imóvel não encontrado.'),
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/instagram/properties/{propertyId}/publications',
    tags: ['Instagram'],
    summary: 'Registra a publicação de um imóvel após revisão',
    description:
      'Um envio por tenant, imóvel e conta Instagram. A conta pertence ao usuário autenticado, que ' +
      'precisa ter acesso atual ao imóvel, e o imóvel precisa estar publicado. Uma solicitação ' +
      'repetida não produz outro post. Falha externa não altera o imóvel no site. O cliente ' +
      'gera requestId por operação e o reutiliza nas repetições: o mesmo requestId devolve o ' +
      'envio atual sem colocá-lo de novo na fila.',
    security,
    request: {
      params: propertyParams,
      body: {
        required: true,
        content: { 'application/json': { schema: instagramPublicationSchema } },
      },
    },
    responses: {
      202: {
        description: 'Publicação registrada ou já existente.',
        content: { 'application/json': { schema: z.object({ publication }) } },
      },
      400: jsonError('Legenda ou imagens inválidas, ou conta precisa ser reconectada.'),
      403: forbidden,
      404: jsonError('INSTAGRAM_PROPERTY_NOT_FOUND: imóvel não encontrado.'),
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/instagram/publications/{id}/retry',
    tags: ['Instagram'],
    summary: 'Tenta de novo uma publicação que falhou antes da confirmação',
    description:
      'Somente o solicitante com acesso atual ao imóvel. VERIFYING, BLOCKED, PUBLISHING e PUBLISHED ' +
      'não podem ser reenviados por esta rota. O mesmo requestId não cria outra tentativa.',
    security,
    request: {
      params: publicationParams,
      body: {
        required: true,
        content: { 'application/json': { schema: instagramRetrySchema } },
      },
    },
    responses: {
      202: {
        description: 'Nova tentativa registrada; o processamento continua em segundo plano.',
        content: { 'application/json': { schema: z.object({ queued: z.literal(true) }) } },
      },
      400: jsonError('requestId ausente ou inválido.'),
      403: forbidden,
      404: jsonError('INSTAGRAM_PUBLICATION_NOT_FOUND: publicação não encontrada.'),
      409: jsonError(
        'INSTAGRAM_RETRY_UNAVAILABLE: o estado atual não permite nova tentativa segura.',
      ),
      503: disabled,
    },
  })

  // Rotas chamadas pela Meta ou pelo navegador ao voltar da Meta (sem o cliente HTTP do app).
  registry.registerPath({
    method: 'get',
    path: '/instagram/oauth/callback',
    tags: ['Instagram (Meta)'],
    summary: 'Retorno do Instagram Login',
    description:
      'Chamado pelo navegador ao voltar da Meta com `code` e `state`. Usa a sessão do Ketris e o ' +
      'cookie de estado; redireciona para `/{locale}/dashboard/profile?instagram=connected|error` ' +
      'no idioma do cookie `NEXT_LOCALE`.',
    request: {
      query: z.object({
        code: z.string().optional(),
        state: z.string().optional(),
        error: z.string().optional(),
      }),
    },
    responses: {
      307: { description: 'Redirecionamento para o perfil com o resultado.' },
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/instagram/deauthorize',
    tags: ['Instagram (Meta)'],
    summary: 'Callback de desautorização da Meta',
    description:
      'Registra a exclusão dos dados da integração do usuário indicado no `signed_request`, ' +
      'bloqueia trabalho novo e faz a limpeza imediata. A cron conclui a exclusão.',
    request: {
      body: {
        required: true,
        content: { 'application/x-www-form-urlencoded': { schema: signedRequestBody } },
      },
    },
    responses: {
      200: {
        description: 'Exclusão registrada.',
        content: { 'application/json': { schema: z.object({ success: z.literal(true) }) } },
      },
      400: jsonError('INSTAGRAM_INVALID_REQUEST: corpo sem formulário válido.'),
      401: jsonError('INSTAGRAM_INVALID_SIGNATURE: assinatura inválida.'),
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'post',
    path: '/instagram/data-deletion',
    tags: ['Instagram (Meta)'],
    summary: 'Callback de exclusão de dados da Meta',
    description:
      'Registra a exclusão, faz a limpeza imediata e devolve a URL de acompanhamento e o código ' +
      'de confirmação exigidos pela Meta. A exclusão fica pendente até a próxima varredura da cron.',
    request: {
      body: {
        required: true,
        content: { 'application/x-www-form-urlencoded': { schema: signedRequestBody } },
      },
    },
    responses: {
      200: {
        description: 'Exclusão registrada.',
        content: {
          'application/json': {
            schema: z.object({ url: z.string().url(), confirmation_code: z.string().uuid() }),
          },
        },
      },
      400: jsonError('INSTAGRAM_INVALID_REQUEST: corpo sem formulário válido.'),
      401: jsonError('INSTAGRAM_INVALID_SIGNATURE: assinatura inválida.'),
      503: disabled,
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/instagram/deletion-status',
    tags: ['Instagram (Meta)'],
    summary: 'Status público de uma exclusão de dados',
    request: {
      query: z.object({
        receipt: z.string().openapi({
          description:
            'Código de confirmação devolvido em data-deletion, ou o comprovante assinado antigo.',
        }),
      }),
    },
    responses: {
      200: {
        description: 'Estado da exclusão.',
        content: {
          'application/json': {
            schema: z.object({
              confirmation_code: z.string(),
              status: z.enum(['pending', 'completed']),
              requested_at: z.string().datetime().nullable(),
              completed_at: z.string().datetime().nullable(),
              scope: z.string(),
            }),
          },
        },
      },
      404: jsonError('INSTAGRAM_INVALID_RECEIPT: comprovante inválido.'),
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/instagram/media/{id}/{index}',
    tags: ['Instagram (Meta)'],
    summary: 'Imagem preparada para a Meta baixar',
    description:
      'URL assinada e temporária (até 48 h) usada pela Meta para buscar a foto da publicação.',
    request: {
      params: z.object({
        id: z.string().openapi({ description: 'ID da publicação.' }),
        index: z.string().regex(/^\d+$/).openapi({ description: 'Posição da foto.' }),
      }),
      query: z.object({ expires: z.string(), signature: z.string() }),
    },
    responses: {
      200: { description: 'Imagem JPEG.', content: { 'image/jpeg': { schema: z.string() } } },
      404: { description: 'Assinatura inválida, expirada ou imagem indisponível (corpo vazio).' },
    },
  })
}
