import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import type { ZodTypeAny } from 'zod'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  chargeReasonRequestSchema,
  createChargeRequestSchema,
  exportChargesQuerySchema,
  exportOwnerStatementQuerySchema,
  financialSummaryQuerySchema,
  listChargesQuerySchema,
  ownerIncomeReportQuerySchema,
  ownerStatementQuerySchema,
  registerChargePaymentRequestSchema,
  updateChargeRequestSchema,
  waiveChargeLateFeesRequestSchema,
} from './schemas/charge-input.schema'
import { initChargeReceiptUploadRequestSchema } from './schemas/charge-receipt.schema'
import {
  chargeHistoryResponseSchema,
  chargeIdParamsSchema,
  chargeReceiptDownloadResponseSchema,
  chargeReceiptParamsSchema,
  chargeReceiptUploadResponseSchema,
  chargeResponseSchema,
  chargesResponseSchema,
  financialSummarySchema,
} from './schemas/charge.schema'
import {
  lateFeeSettingsResponseSchema,
  updateLateFeeSettingsRequestSchema,
} from './schemas/late-fee-settings.schema'
import { ownerStatementSchema } from './schemas/owner-statement.schema'

const json = (schema: ZodTypeAny) => ({ 'application/json': { schema } })
const error = (description: string) => ({ description, content: json(errorResponseSchema) })

const unauthorized = error('Access token ausente, inválido ou expirado.')
const ownerOnly = error('Só o dono da imobiliária (OWNER) gerencia o financeiro.')
const notFound = error('Cobrança não encontrada no escopo do usuário.')
const invalidBody = error('Corpo, parâmetros ou query inválidos.')

export function registerFinancialOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/financial/charges',
    tags: ['Financial'],
    summary: 'Lista cobranças autorizadas para o usuário autenticado',
    description:
      'OWNER consulta o tenant. PROPERTY_OWNER vê as cobranças dos contratos dos imóveis dele. RENTER vê só RECEIVABLE dos contratos em que é RENTER. AGENT recebe 403. O filtro status=OVERDUE traz pendentes e agendadas vencidas; PENDING e SCHEDULED trazem só as que ainda não venceram.',
    security: [{ bearerAuth: [] }],
    request: { query: listChargesQuerySchema },
    responses: {
      200: { description: 'Página de cobranças.', content: json(chargesResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges',
    tags: ['Financial'],
    summary: 'Cria uma cobrança (avulsa ou vinculada a um contrato)',
    description: 'O código COB-AAAA-NNNN é sequencial por tenant. A criação fica no histórico.',
    security: [{ bearerAuth: [] }],
    request: { body: { content: json(createChargeRequestSchema) } },
    responses: {
      201: { description: 'Cobrança criada.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: error('Contrato não encontrado no tenant.'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/charges/{id}',
    tags: ['Financial'],
    summary: 'Detalha uma cobrança no escopo do usuário',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema },
    responses: {
      200: { description: 'Cobrança.', content: json(chargeResponseSchema) },
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/financial/charges/{id}',
    tags: ['Financial'],
    summary: 'Edita descrição, tipo, valor ou vencimento',
    description:
      'Não troca status (use payment, payment-reversal e cancel). Paga ou cancelada só aceita mudar a descrição. A mudança fica no histórico.',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema, body: { content: json(updateChargeRequestSchema) } },
    responses: {
      200: { description: 'Cobrança atualizada.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_LOCKED ou CHARGE_CONCURRENT_CHANGE.'),
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/financial/charges/{id}',
    tags: ['Financial'],
    summary: 'Exclui uma cobrança sem movimento',
    description:
      'Só pendente ou agendada que nunca teve pagamento, estorno ou cancelamento. A exclusão fica no histórico.',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema },
    responses: {
      204: { description: 'Cobrança excluída.' },
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_HAS_MOVEMENT ou CHARGE_CONCURRENT_CHANGE.'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges/{id}/receipt-uploads',
    tags: ['Financial'],
    summary: 'Gera a URL assinada para enviar o comprovante do pagamento',
    description:
      'PDF, JPG ou PNG até 10 MB. O arquivo vai direto para o S3 e o uploadToken é usado em POST /payment.',
    security: [{ bearerAuth: [] }],
    request: {
      params: chargeIdParamsSchema,
      body: { content: json(initChargeReceiptUploadRequestSchema) },
    },
    responses: {
      201: {
        description: 'URL e token de envio.',
        content: json(chargeReceiptUploadResponseSchema),
      },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_ALREADY_SETTLED.'),
      503: error('CHARGE_RECEIPT_STORAGE_UNAVAILABLE.'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges/{id}/payment',
    tags: ['Financial'],
    summary: 'Registra o pagamento de uma cobrança pendente, agendada ou atrasada',
    description:
      'Grava quem deu baixa. Em cobrança a receber de contrato, grava também o valor recebido com a multa e os juros calculados para paidAt (lateFees na resposta); o estorno apaga esses valores. Com receiptUploadToken, confere tamanho, hash e tipo do arquivo enviado e anexa o comprovante.',
    security: [{ bearerAuth: [] }],
    request: {
      params: chargeIdParamsSchema,
      body: { content: json(registerChargePaymentRequestSchema) },
    },
    responses: {
      200: { description: 'Pagamento registrado.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error(
        'CHARGE_ALREADY_SETTLED, CHARGE_RECEIPT_UPLOAD_EXPIRED ou CHARGE_CONCURRENT_CHANGE.',
      ),
      422: error('CHARGE_RECEIPT_INVALID.'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges/{id}/payment-reversal',
    tags: ['Financial'],
    summary: 'Estorna o pagamento (volta ao status de antes do pagamento)',
    description:
      'Motivo obrigatório. A cobrança volta a pendente ou agendada, conforme estava quando o pagamento foi registrado (pendente se não houver registro). O comprovante continua acessível pelo histórico.',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema, body: { content: json(chargeReasonRequestSchema) } },
    responses: {
      200: { description: 'Pagamento estornado.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_NOT_PAID ou CHARGE_CONCURRENT_CHANGE.'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges/{id}/cancel',
    tags: ['Financial'],
    summary: 'Cancela uma cobrança pendente, agendada ou atrasada',
    description: 'Motivo obrigatório. Cancelada não reabre.',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema, body: { content: json(chargeReasonRequestSchema) } },
    responses: {
      200: { description: 'Cobrança cancelada.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_ALREADY_SETTLED ou CHARGE_CONCURRENT_CHANGE.'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/financial/charges/{id}/late-fee-waiver',
    tags: ['Financial'],
    summary: 'Dispensa a multa, os juros ou os dois de uma cobrança em aberto',
    description:
      'Só OWNER, em cobrança a receber de contrato ainda em aberto. Dispensa só o que está acima de zero hoje (America/Sao_Paulo): antes do vencimento ou com taxa 0% não há o que dispensar (CHARGE_NOTHING_TO_WAIVE). Motivo obrigatório; quem dispensou e o motivo ficam no histórico (LATE_FEES_WAIVED). A dispensa vale também para a baixa.',
    security: [{ bearerAuth: [] }],
    request: {
      params: chargeIdParamsSchema,
      body: { content: json(waiveChargeLateFeesRequestSchema) },
    },
    responses: {
      200: { description: 'Encargos dispensados.', content: json(chargeResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
      409: error('CHARGE_ALREADY_SETTLED, CHARGE_NOTHING_TO_WAIVE ou CHARGE_CONCURRENT_CHANGE.'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/charges/{id}/history',
    tags: ['Financial'],
    summary: 'Histórico de auditoria da cobrança (só OWNER)',
    security: [{ bearerAuth: [] }],
    request: { params: chargeIdParamsSchema },
    responses: {
      200: {
        description: 'Eventos, do mais recente ao mais antigo.',
        content: json(chargeHistoryResponseSchema),
      },
      401: unauthorized,
      403: ownerOnly,
      404: notFound,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/charges/{id}/receipts/{receiptId}/download',
    tags: ['Financial'],
    summary: 'URL temporária para baixar um comprovante',
    description:
      'Quem vê a cobrança baixa o comprovante vigente. Comprovantes antigos (estornados) só o OWNER do tenant da cobrança, pelo histórico.',
    security: [{ bearerAuth: [] }],
    request: { params: chargeReceiptParamsSchema },
    responses: {
      200: {
        description: 'URL assinada (60 s).',
        content: json(chargeReceiptDownloadResponseSchema),
      },
      401: unauthorized,
      403: ownerOnly,
      404: error('CHARGE_RECEIPT_NOT_FOUND.'),
      422: error('CHARGE_RECEIPT_INVALID.'),
      503: error('CHARGE_RECEIPT_STORAGE_UNAVAILABLE.'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/summary',
    tags: ['Financial'],
    summary: 'Resumo financeiro do tenant (só OWNER)',
    description:
      'monthlyReceivable soma as RECEIVABLE ainda em aberto (PENDING ou SCHEDULED) com vencimento no mês (month, padrão o atual). monthlySeries traz os 6 meses que terminam nele com o total faturado de cada um (RECEIVABLE não canceladas, pagas ou em aberto). overdueTotal, defaultRatePercentage e occupancyRatePercentage são a posição de hoje; upcomingDues traz até 5 cobranças pendentes que vencem de hoje em diante. Valores em BRL.',
    security: [{ bearerAuth: [] }],
    request: { query: financialSummaryQuerySchema },
    responses: {
      200: { description: 'Resumo.', content: json(financialSummarySchema) },
      401: unauthorized,
      403: ownerOnly,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/charges/export',
    tags: ['Financial'],
    summary: 'Exporta em CSV as cobranças com vencimento no mês (só OWNER)',
    description:
      'A receber e a pagar. Separador ";", decimal com vírgula, datas DD/MM/AAAA e BOM UTF-8 para abrir no Excel. O locale só muda cabeçalhos e rótulos.',
    security: [{ bearerAuth: [] }],
    request: { query: exportChargesQuerySchema },
    responses: {
      200: {
        description: 'Arquivo CSV.',
        content: { 'text/csv': { schema: { type: 'string' } } },
      },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/late-fee-settings',
    tags: ['Financial'],
    summary: 'Multa e juros padrão da conta',
    description:
      'OWNER e AGENT consultam. Valem para os contratos sem multa e juros próprios. Enquanto a conta não define o padrão, a resposta traz 0 e 0 com updatedAt nulo.',
    security: [{ bearerAuth: [] }],
    responses: {
      200: { description: 'Padrão da conta.', content: json(lateFeeSettingsResponseSchema) },
      401: unauthorized,
      403: error('Só OWNER e AGENT consultam.'),
    },
  })

  registry.registerPath({
    method: 'put',
    path: '/financial/late-fee-settings',
    tags: ['Financial'],
    summary: 'Define a multa e os juros padrão da conta (só OWNER)',
    description:
      'Multa de 0 a 20% e juros de 0 a 10% ao mês, com até 2 casas decimais. Os contratos sem multa e juros próprios passam a usar os novos valores; os contratos criados depois copiam o padrão do momento.',
    security: [{ bearerAuth: [] }],
    request: { body: { content: json(updateLateFeeSettingsRequestSchema) } },
    responses: {
      200: { description: 'Padrão salvo.', content: json(lateFeeSettingsResponseSchema) },
      400: invalidBody,
      401: unauthorized,
      403: ownerOnly,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/owner-statement',
    tags: ['Financial'],
    summary: 'Extrato do mês do proprietário, por imóvel e no total',
    description:
      'Para PROPERTY_OWNER (imóveis da própria conta em que é o dono e contratos em que está vinculado como Locador) e para OWNER (contratos de outras contas em que está vinculado como Locador). Considera só cobranças a receber: as pagas no mês (pela data do pagamento) e as em aberto que vencem no mês (America/Sao_Paulo). Imóveis com contrato ativo aparecem mesmo sem movimento. Datas no formato AAAA-MM-DD e valores em BRL.',
    security: [{ bearerAuth: [] }],
    request: { query: ownerStatementQuerySchema },
    responses: {
      200: { description: 'Extrato.', content: json(ownerStatementSchema) },
      400: invalidBody,
      401: unauthorized,
      403: error(
        'Só o proprietário (PROPERTY_OWNER ou OWNER vinculado como Locador) vê o extrato.',
      ),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/owner-statement/export',
    tags: ['Financial'],
    summary: 'Baixa o extrato do mês do proprietário em CSV ou PDF',
    description:
      'Mesmo conteúdo e mesmo acesso de GET /financial/owner-statement. CSV com uma linha por cobrança, separador ";", decimal com vírgula, datas DD/MM/AAAA e BOM UTF-8. PDF A4 com os totais do mês e um bloco por imóvel. O locale muda cabeçalhos e rótulos.',
    security: [{ bearerAuth: [] }],
    request: { query: exportOwnerStatementQuerySchema },
    responses: {
      200: {
        description: 'Arquivo do extrato.',
        content: {
          'text/csv': { schema: { type: 'string' } },
          'application/pdf': { schema: { type: 'string', format: 'binary' } },
        },
      },
      400: invalidBody,
      401: unauthorized,
      403: error(
        'Só o proprietário (PROPERTY_OWNER ou OWNER vinculado como Locador) baixa o extrato.',
      ),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/financial/owner-statement/income-report',
    tags: ['Financial'],
    summary: 'Baixa em PDF o informe anual de rendimentos de aluguel do proprietário',
    description:
      'Mesmo acesso do extrato. Soma as cobranças a receber pagas no ano (pela data do pagamento, com multa e juros recebidos), por imóvel e por contrato, mês a mês. Mostra o nome do locatário com o CPF mascarado, como na tela do contrato. A taxa de administração sai zerada até a imobiliária passar a registrá-la. O locale muda os rótulos.',
    security: [{ bearerAuth: [] }],
    request: { query: ownerIncomeReportQuerySchema },
    responses: {
      200: {
        description: 'Informe em PDF.',
        content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
      },
      400: invalidBody,
      401: unauthorized,
      403: error(
        'Só o proprietário (PROPERTY_OWNER ou OWNER vinculado como Locador) baixa o informe.',
      ),
      503: error('Não foi possível acessar a proteção dos dados do contrato.'),
    },
  })
}
