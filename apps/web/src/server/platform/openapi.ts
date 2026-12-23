import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import { authenticatedPlatformAdminSchema } from './schemas/platform-admin.schema'
import {
  createTenantRequestSchema,
  createTenantResponseSchema,
} from './schemas/create-tenant.schema'
import {
  getPlatformAdminResponseSchema,
  listPlatformAdminsResponseSchema,
} from './schemas/list-platform-admins.schema'
import {
  listTenantUsersQuerySchema,
  listTenantUsersResponseSchema,
} from './schemas/list-tenant-users.schema'
import {
  getTenantResponseSchema,
  listTenantsQuerySchema,
  listTenantsResponseSchema,
} from './schemas/list-tenants.schema'
import {
  listPlatformPlansResponseSchema,
  platformPlanSchema,
  updatePlatformPlanRequestSchema,
  updatePlatformPlanResponseSchema,
} from './schemas/platform-plan.schema'
import { platformFinanceResponseSchema } from './schemas/platform-finance.schema'
import {
  accessPaymentWebhookEventSchema,
  accessPaymentWebhookResponseSchema,
  startAccessPaymentRequestSchema,
  startAccessPaymentResponseSchema,
  tenantAccessPlanResponseSchema,
  tenantPlanOptionsResponseSchema,
} from './schemas/tenant-access-plan.schema'
import {
  listTenantInvoicesResponseSchema,
  markPlatformInvoicePaidResponseSchema,
} from './schemas/platform-invoice.schema'
import { platformOverviewResponseSchema } from './schemas/platform-overview.schema'
import {
  loginPlatformRequestSchema,
  loginPlatformResponseSchema,
} from './schemas/login-platform.schema'
import {
  refreshPlatformTokenRequestSchema,
  refreshPlatformTokenResponseSchema,
} from './schemas/refresh-platform-token.schema'
import { systemHealthResponseSchema } from './schemas/system-health.schema'
import { tenantAccessResponseSchema } from './schemas/tenant-access.schema'
import { tenantPlanResponseSchema } from './schemas/tenant-plan.schema'
import {
  monthlyChargeSchema,
  platformTenantSchema,
  tenantAccountTypeSchema,
  tenantSummarySchema,
} from './schemas/tenant.schema'
import {
  updatePlatformAdminRequestSchema,
  updatePlatformAdminResponseSchema,
} from './schemas/update-platform-admin.schema'
import {
  updateTenantAccountRequestSchema,
  updateTenantAccountResponseSchema,
} from './schemas/update-tenant-account.schema'

const platformAdminIdParamsSchema = z.object({
  id: z
    .string()
    .openapi({ description: 'ID do platform admin.', example: 'clx1y2z3a0000abcd1234efgh' }),
})

const tenantIdParamsSchema = z.object({
  id: z.string().openapi({ description: 'ID do tenant.', example: 'clx1y2z3a0000abcd1234efgh' }),
})

export function registerPlatformOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/tenants/current/plan',
    tags: ['Platform'],
    summary: 'Plano da própria conta, com o uso, a capacidade e a mensalidade estimada (só OWNER)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Plano do tipo de conta do tenant autenticado.',
        content: { 'application/json': { schema: tenantPlanResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só o dono da conta (OWNER) vê o plano.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'A conta não tem plano cadastrado (PLATFORM_PLAN_NOT_FOUND).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/tenants/current/plans',
    tags: ['Platform'],
    summary: 'Planos cadastrados para comparar; marca o plano do tipo de conta (só OWNER)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Os planos da plataforma. Só o plano com `current: true` pode ser pago.',
        content: { 'application/json': { schema: tenantPlanOptionsResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só o dono da conta (OWNER) vê os planos.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/tenants/current/subscription',
    tags: ['Platform'],
    summary: 'Acesso pago do Ketris da própria conta (só OWNER)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description:
          'Até quando a conta tem acesso pago, o preço de 1 mês, a cobrança pendente e se o ' +
          'pagamento está disponível.',
        content: { 'application/json': { schema: tenantAccessPlanResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só o dono da conta (OWNER) vê o acesso pago.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'A conta não tem plano cadastrado (PLATFORM_PLAN_NOT_FOUND).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/tenants/current/subscription',
    tags: ['Platform'],
    summary: 'Paga 1 mês de acesso com Pix ou cartão (só OWNER)',
    description:
      'Cria uma cobrança avulsa no Asaas com o `monthlyPrice` do plano e vencimento hoje. No Pix, ' +
      'devolve o QR Code. No cartão, devolve a página do Asaas onde a pessoa digita o cartão. ' +
      'Repetir o pedido reaproveita a cobrança pendente com o mesmo valor, também ao trocar Pix e ' +
      'cartão. Se o preço mudou ou a cobrança não está mais aberta, ela é cancelada e outra é ' +
      'criada. Pagar com o acesso ainda válido é permitido. O acesso só aumenta quando o webhook ' +
      'do Asaas confirma o pagamento.',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: { 'application/json': { schema: startAccessPaymentRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'O Pix ou a página do cartão da cobrança de 1 mês.',
        content: { 'application/json': { schema: startAccessPaymentResponseSchema } },
      },
      400: {
        description: 'Forma de pagamento ausente ou desconhecida.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só o dono da conta (OWNER) paga.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'A conta não tem plano cadastrado (PLATFORM_PLAN_NOT_FOUND).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'A conta é isenta de cobrança (SUBSCRIPTION_BILLING_EXEMPT). Ou o pagamento de 1 mês ' +
          'está em análise no Asaas (ACCESS_PAYMENT_IN_ANALYSIS). Ou a cobrança pendente mudou ' +
          'ao mesmo tempo por outra requisição (ACCESS_PAYMENT_CHANGED); tente de novo.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      422: {
        description:
          'Falta CPF ou CNPJ, ou o e-mail do responsável pela conta (SUBSCRIPTION_PAYER_INCOMPLETE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      502: {
        description: 'O Asaas respondeu com erro (PAYMENT_GATEWAY_FAILED).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      503: {
        description: 'Pagamento desligado ou sem configuração (PAYMENT_GATEWAY_UNAVAILABLE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/webhooks/asaas',
    tags: ['Platform'],
    summary: 'Webhook do Asaas para o acesso pago do Ketris',
    description:
      'Autenticado pelo header `asaas-access-token`. `PAYMENT_RECEIVED` ou `PAYMENT_CONFIRMED` de uma ' +
      'cobrança pendente de 1 mês do Ketris aumenta o acesso da conta em 1 mês e passa a conta de ' +
      'TRIAL para ACTIVE. Uma conta SUSPENDED ou CANCELED ganha o mês, mas não muda de situação. ' +
      'Outros eventos, cobranças que não são do Ketris e reenvios respondem 200 sem mudar nada.',
    request: {
      headers: z.object({ 'asaas-access-token': z.string() }),
      body: { content: { 'application/json': { schema: accessPaymentWebhookEventSchema } } },
    },
    responses: {
      200: {
        description: 'Evento recebido.',
        content: { 'application/json': { schema: accessPaymentWebhookResponseSchema } },
      },
      400: {
        description: 'Corpo inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Token do webhook ausente ou inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      503: {
        description: 'Pagamento desligado ou sem configuração (PAYMENT_GATEWAY_UNAVAILABLE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/tenants/current/access',
    tags: ['Platform'],
    summary: 'Situação do teste grátis da própria conta (qualquer usuário da conta)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Fim do teste e se ele já venceu, para a tela bloquear o uso.',
        content: { 'application/json': { schema: tenantAccessResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/logout',
    tags: ['Platform'],
    summary: 'Revoga o refresh token da sessão de plataforma',
    request: {
      body: { content: { 'application/json': { schema: refreshPlatformTokenRequestSchema } } },
    },
    responses: {
      204: { description: 'Sessão revogada, inclusive se o token já estiver inválido.' },
      400: {
        description: 'Corpo da requisição inválido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
  registry.register('AuthenticatedPlatformAdmin', authenticatedPlatformAdminSchema)
  registry.register('TenantSummary', tenantSummarySchema)
  registry.register('PlatformTenant', platformTenantSchema)
  registry.register('MonthlyCharge', monthlyChargeSchema)
  registry.register('PlatformPlan', platformPlanSchema)

  registry.registerPath({
    method: 'post',
    path: '/platform/login',
    tags: ['Platform'],
    summary: 'Autentica um platform admin por e-mail e senha',
    description:
      'Independente do login de tenant (/auth/login) — token assinado com uma chave própria, sem ' +
      'tenantId nenhum no payload.',
    request: {
      body: { content: { 'application/json': { schema: loginPlatformRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Login bem-sucedido.',
        content: { 'application/json': { schema: loginPlatformResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Credenciais inválidas ou conta desativada.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      429: {
        description:
          'Limite de tentativas atingido (`RATE_LIMIT_EXCEEDED`): pelo endereço de origem ou pelas ' +
          'falhas de senha acumuladas no mesmo e-mail, mesmo vindas de outros endereços. ' +
          'Retry-After indica quando tentar novamente.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/refresh',
    tags: ['Platform'],
    summary: 'Troca um refresh token de platform admin válido por um novo access token',
    description: 'Mesma rotação já usada em /auth/refresh, num par de tokens separado.',
    request: {
      body: { content: { 'application/json': { schema: refreshPlatformTokenRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Novo access token e refresh token emitidos.',
        content: { 'application/json': { schema: refreshPlatformTokenResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description:
          'Refresh token inválido, expirado, revogado ou de um platform admin inexistente.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/admins',
    tags: ['Platform'],
    summary: 'Lista todos os platform admins',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Lista de platform admins.',
        content: { 'application/json': { schema: listPlatformAdminsResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/admins/{id}',
    tags: ['Platform'],
    summary: 'Consulta um platform admin',
    security: [{ bearerAuth: [] }],
    request: { params: platformAdminIdParamsSchema },
    responses: {
      200: {
        description: 'Platform admin encontrado.',
        content: { 'application/json': { schema: getPlatformAdminResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Platform admin não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/platform/admins/{id}',
    tags: ['Platform'],
    summary: 'Atualiza nome, e-mail, papel ou reativa um platform admin (papel ADMIN)',
    security: [{ bearerAuth: [] }],
    request: {
      params: platformAdminIdParamsSchema,
      body: { content: { 'application/json': { schema: updatePlatformAdminRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Platform admin atualizado.',
        content: { 'application/json': { schema: updatePlatformAdminResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só platform admins com o papel ADMIN podem executar esta ação.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Platform admin não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'Já existe um platform admin com este e-mail.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/platform/admins/{id}',
    tags: ['Platform'],
    summary: 'Desativa um platform admin — soft delete (papel ADMIN)',
    description: 'Um platform admin não pode desativar a própria conta por esta rota.',
    security: [{ bearerAuth: [] }],
    request: { params: platformAdminIdParamsSchema },
    responses: {
      200: {
        description: 'Platform admin desativado.',
        content: { 'application/json': { schema: updatePlatformAdminResponseSchema } },
      },
      400: {
        description: 'Tentativa de desativar a própria conta.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só platform admins com o papel ADMIN podem executar esta ação.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Platform admin não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/overview',
    tags: ['Platform'],
    summary: 'Métricas agregadas da plataforma (tenants, corretores, imóveis, crescimento)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Visão geral da plataforma.',
        content: { 'application/json': { schema: platformOverviewResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/tenants',
    tags: ['Platform'],
    summary: 'Lista os tenants da plataforma, paginados',
    description:
      'Busca por nome ou slug, filtros de situação e tipo de conta. `statusCounts` traz os totais por situação com a busca e o tipo aplicados.',
    security: [{ bearerAuth: [] }],
    request: { query: listTenantsQuerySchema },
    responses: {
      200: {
        description: 'Página de tenants.',
        content: { 'application/json': { schema: listTenantsResponseSchema } },
      },
      400: {
        description: 'Parâmetros de busca inválidos.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/tenants',
    tags: ['Platform'],
    summary: 'Cria um novo tenant (papel ADMIN)',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: createTenantRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Tenant criado.',
        content: { 'application/json': { schema: createTenantResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só platform admins com o papel ADMIN podem executar esta ação.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'Já existe um tenant com este slug.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/system/health',
    tags: ['Platform'],
    summary: 'Saúde real da plataforma: banco de dados, tempo no ar e erros recentes do Sentry',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Medição feita no momento da requisição.',
        content: { 'application/json': { schema: systemHealthResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/finance',
    tags: ['Platform'],
    summary: 'Receita recorrente da plataforma calculada pelos planos (MRR, churn e mensalidades)',
    description:
      'Os valores são mensalidades CALCULADAS a partir do plano de cada tipo de conta e do uso ' +
      'atual: não há integração de cobrança nem de pagamento, nada é faturado ou recebido. Só ' +
      'contas ACTIVE entram no MRR; o tenant de sistema dos locatários não é cobrado. Churn do ' +
      'mês (fuso America/Sao_Paulo): base = contas ACTIVE às 00:00 do dia 1 (TRIAL e SUSPENDED ' +
      'não entram); cancelamentos = contas da base que mudaram para CANCELED no mês, contadas uma ' +
      'vez, mesmo que reativadas depois. É calculado pelo histórico de situações, então não muda ' +
      'retroativamente.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Resumo financeiro do mês corrente.',
        content: { 'application/json': { schema: platformFinanceResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/plans',
    tags: ['Platform'],
    summary: 'Lista os planos da plataforma (um por tipo de conta) com as contas ativas em cada um',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Planos.',
        content: { 'application/json': { schema: listPlatformPlansResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/platform/plans/{accountType}',
    tags: ['Platform'],
    summary: 'Edita o preço, o limite incluso e o preço por unidade extra de um plano',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ accountType: tenantAccountTypeSchema }),
      body: { content: { 'application/json': { schema: updatePlatformPlanRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Plano atualizado.',
        content: { 'application/json': { schema: updatePlatformPlanResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description:
          'Access token de platform admin ausente, inválido ou expirado, ou admin desativado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Só platform admins com a função ADMIN podem fazer esta alteração (FORBIDDEN).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Tipo de conta inexistente.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/platform/tenants/{id}/account',
    tags: ['Platform'],
    summary: 'Define o tipo de conta e a situação de um tenant',
    description:
      'O tipo de conta define o plano usado no cálculo da mensalidade (ver /platform/plans). ' +
      'Toda mudança de situação é registrada no histórico (base do churn) com data e autor; ' +
      'reativar adiciona uma nova mudança, sem apagar o cancelamento anterior. canceledAt é só a ' +
      'data do cancelamento atual (exibição): preenchida ao cancelar, limpa ao reativar.',
    security: [{ bearerAuth: [] }],
    request: {
      params: tenantIdParamsSchema,
      body: { content: { 'application/json': { schema: updateTenantAccountRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Tenant atualizado.',
        content: { 'application/json': { schema: updateTenantAccountResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (falha de validação Zod).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description:
          'Access token de platform admin ausente, inválido ou expirado, ou admin desativado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Só platform admins com a função ADMIN podem fazer esta alteração (FORBIDDEN).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Tenant não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'O tipo de conta ou a situação do tenant foi alterado por outra requisição desde a ' +
          'leitura (TENANT_ACCOUNT_CHANGED_CONCURRENTLY); recarregue e tente de novo. Ou a ' +
          'conta isenta de cobrança iria para SUSPENDED ou BLOCKED ' +
          '(TENANT_BILLING_EXEMPT_STATUS_CONFLICT); tire a isenção na mesma alteração.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/tenants/{id}/invoices',
    tags: ['Platform'],
    summary: 'Lista as faturas da plataforma de um tenant',
    description:
      'Da mais recente para a mais antiga. overdue indica fatura em aberto que já venceu ' +
      '(vencimento no dia 10, fuso America/Sao_Paulo).',
    security: [{ bearerAuth: [] }],
    request: { params: tenantIdParamsSchema },
    responses: {
      200: {
        description: 'Faturas do tenant.',
        content: { 'application/json': { schema: listTenantInvoicesResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Valores de cobrança não aparecem para a função AGENT (FORBIDDEN).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Tenant não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/platform/tenants/{id}/invoices/{invoiceId}/payment',
    tags: ['Platform'],
    summary: 'Marca uma fatura da plataforma como paga',
    description:
      'Registra o pagamento com data e autor. Se a conta estava suspensa por falta de pagamento ' +
      'e não restar outra fatura vencida além da tolerância, ela volta a ACTIVE e a mudança entra ' +
      'no histórico com o motivo PAYMENT_RECEIVED. Suspensões manuais não são desfeitas.',
    security: [{ bearerAuth: [] }],
    request: {
      params: tenantIdParamsSchema.extend({
        invoiceId: z
          .string()
          .openapi({ description: 'ID da fatura.', example: 'clx1y2z3a0000abcd1234efgh' }),
      }),
    },
    responses: {
      200: {
        description: 'Fatura paga e situação atual da conta.',
        content: { 'application/json': { schema: markPlatformInvoicePaidResponseSchema } },
      },
      401: {
        description:
          'Access token de platform admin ausente, inválido ou expirado, ou admin desativado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Só platform admins com a função ADMIN registram pagamentos (FORBIDDEN).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description:
          'Tenant ou fatura não encontrados, ou a fatura é de outro tenant ' +
          '(TENANT_NOT_FOUND, PLATFORM_INVOICE_NOT_FOUND).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'A fatura já estava paga (PLATFORM_INVOICE_ALREADY_PAID).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/tenants/{id}/users',
    tags: ['Platform'],
    summary: 'Lista os usuários de um tenant, paginados',
    description: 'Um platform admin enxerga todos os usuários do tenant, de qualquer papel.',
    security: [{ bearerAuth: [] }],
    request: { params: tenantIdParamsSchema, query: listTenantUsersQuerySchema },
    responses: {
      200: {
        description: 'Lista de usuários do tenant.',
        content: { 'application/json': { schema: listTenantUsersResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Tenant não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/platform/tenants/{id}',
    tags: ['Platform'],
    summary: 'Consulta um tenant com a mensalidade calculada',
    security: [{ bearerAuth: [] }],
    request: { params: tenantIdParamsSchema },
    responses: {
      200: {
        description: 'Tenant encontrado.',
        content: { 'application/json': { schema: getTenantResponseSchema } },
      },
      401: {
        description: 'Access token de platform admin ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Tenant não encontrado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
