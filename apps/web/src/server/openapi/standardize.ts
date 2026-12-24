import type { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi'
import { API_CONTRACT_HEADER, API_CONTRACT_VERSION } from '@shared/config/api-contract'
import { allowsApiRequestAfterTrial } from '@shared/lib/auth/trial-expired-access'
import { allowsApiRequestWhileOverdue } from '@shared/lib/auth/overdue-access'

type OpenAPIObject = ReturnType<OpenApiGeneratorV3['generateDocument']>
type PathItem = NonNullable<OpenAPIObject['paths'][string]>
type OperationObject = NonNullable<PathItem['get']>
type Responses = NonNullable<OperationObject['responses']>
type ResponseEntry = Responses[string]
type InlineResponse = Exclude<ResponseEntry, { $ref: string }>

/** A response may be a `$ref` to a shared component; only inline ones carry description/content. */
function isInlineResponse(response: ResponseEntry | undefined): response is InlineResponse {
  return response !== undefined && !('$ref' in response)
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const
const ERROR_RESPONSE = { $ref: '#/components/schemas/ErrorResponse' }
const CLIENT_UPDATE_DESCRIPTION =
  'CLIENT_UPDATE_REQUIRED: recarregar a aplicação para usar o contrato atual.'
const TRIAL_EXPIRED_DESCRIPTION =
  'TRIAL_EXPIRED: o teste grátis da conta terminou; dono e corretores só consultam até o plano ser ativado.'

const SUBSCRIPTION_OVERDUE_DESCRIPTION =
  'SUBSCRIPTION_OVERDUE: o pagamento da conta está atrasado; dono e corretores só acessam o plano até regularizar.'

function addConflict(responses: Responses, code: string, description: string): void {
  const conflict = responses['409']
  if (conflict !== undefined && !isInlineResponse(conflict)) return
  responses['409'] = conflict
    ? {
        ...conflict,
        description: conflict.description.includes(code)
          ? conflict.description
          : `${conflict.description} Também usado para ${description}`,
      }
    : { description }
}

/** Ordem e descrição das seções exibidas no Swagger UI. */
export const OPENAPI_TAGS: { name: string; description: string }[] = [
  { name: 'Auth', description: 'Login, sessão, códigos por e-mail e usuários do tenant.' },
  { name: 'Registration', description: 'Cadastro público de contas.' },
  { name: 'Marketplace', description: 'Vitrine pública, perfis públicos, favoritos e propostas.' },
  {
    name: 'Reviews',
    description: 'Avaliação pública de visitas, autenticada pelo token do convite.',
  },
  { name: 'Properties', description: 'Carteira de imóveis do tenant, mídia e histórico.' },
  { name: 'CRM', description: 'Contatos, leads, oportunidades e interações.' },
  { name: 'Agenda', description: 'Eventos de agenda da equipe.' },
  { name: 'Contracts', description: 'Contratos de locação, partes, documentos e assinaturas.' },
  { name: 'Financial', description: 'Cobranças, pagamentos, comprovantes e resumo financeiro.' },
  { name: 'Maintenance', description: 'Chamados de manutenção, anexos e prestadores.' },
  { name: 'Team', description: 'Corretores, convites, metas e vínculos com a imobiliária.' },
  { name: 'Dashboard', description: 'Indicadores do painel do usuário.' },
  { name: 'Agency Dashboard', description: 'Indicadores consolidados da imobiliária.' },
  { name: 'Face Check', description: 'Gestão de verificações de identidade.' },
  {
    name: 'Face Check Capture',
    description: 'Fluxo público de captura, autenticado pelo token do convite.',
  },
  { name: 'Instagram', description: 'Conexão pessoal e publicação de imóveis no Instagram.' },
  {
    name: 'Instagram (Meta)',
    description: 'Callbacks chamados pela Meta ou pelo navegador ao voltar da Meta.',
  },
  { name: 'Platform', description: 'Administração geral do Ketris (identidade separada).' },
]

function isPlatformPath(pathname: string): boolean {
  return pathname.startsWith('/platform/')
}

/** Rotas de mídia respondem com corpo vazio (404) ou redirecionamento, sem JSON de erro. */
function isBinaryMediaPath(pathname: string): boolean {
  return /\/media\//.test(pathname)
}

function toOperationId(method: string, pathname: string, used: Set<string>): string {
  const words = pathname
    .split('/')
    .filter(Boolean)
    .flatMap((segment) => {
      const param = /^\{(.+)\}$/.exec(segment)
      return param ? ['by', param[1]] : segment.split(/[^a-zA-Z0-9]+/)
    })
    .filter(Boolean)
  const id = method + words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('')
  let unique = id
  for (let index = 2; used.has(unique); index++) unique = `${id}${index}`
  used.add(unique)
  return unique
}

function hasBearer(operation: OperationObject): boolean {
  return (operation.security ?? []).some((requirement) => 'bearerAuth' in requirement)
}

/**
 * Aplica as convenções comuns a todas as operações, para que cada módulo descreva só o que é
 * específico dele: operationId estável, segurança explícita, 401 nas rotas autenticadas, corpo
 * `ErrorResponse` em todas as respostas de erro JSON, cabeçalho de versão do contrato e 409.
 */
export function standardizeOpenApiDocument(
  document: OpenAPIObject,
  requiresApiContract: (pathname: string) => boolean,
): OpenAPIObject {
  const usedIds = new Set<string>()
  for (const [pathname, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) {
      const operation = (item as PathItem | undefined)?.[method]
      if (!operation) continue

      operation.operationId ??= toOperationId(method, pathname, usedIds)
      operation.security ??= []

      const responses: Responses = (operation.responses ??= {})
      if (hasBearer(operation) && !responses['401'])
        responses['401'] = {
          description: isPlatformPath(pathname)
            ? 'Access token de platform admin ausente, inválido ou expirado.'
            : 'Access token ausente, inválido ou expirado.',
          content: { 'application/json': { schema: ERROR_RESPONSE } },
        }

      if (requiresApiContract(`/api${pathname}`)) {
        operation.parameters = [
          ...(operation.parameters ?? []),
          {
            in: 'header',
            name: API_CONTRACT_HEADER,
            required: true,
            schema: { type: 'string', enum: [API_CONTRACT_VERSION] },
            description:
              'Versão do contrato em inglês. Clientes anteriores devem recarregar antes de repetir a operação.',
          },
        ]
        addConflict(responses, 'CLIENT_UPDATE_REQUIRED', CLIENT_UPDATE_DESCRIPTION)
      }

      if (
        hasBearer(operation) &&
        !isPlatformPath(pathname) &&
        !allowsApiRequestAfterTrial(method, `/api${pathname}`)
      )
        addConflict(responses, 'TRIAL_EXPIRED', TRIAL_EXPIRED_DESCRIPTION)

      if (
        hasBearer(operation) &&
        !isPlatformPath(pathname) &&
        !allowsApiRequestWhileOverdue(`/api${pathname}`)
      )
        addConflict(responses, 'SUBSCRIPTION_OVERDUE', SUBSCRIPTION_OVERDUE_DESCRIPTION)

      if (!isBinaryMediaPath(pathname))
        for (const [status, response] of Object.entries(responses))
          if (Number(status) >= 400 && isInlineResponse(response) && !response.content)
            response.content = { 'application/json': { schema: ERROR_RESPONSE } }
    }
  }
  document.tags = OPENAPI_TAGS
  return document
}
