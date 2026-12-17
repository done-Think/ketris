import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import type { z } from 'zod'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'
import { importCommitMaxRows } from '@shared/contracts/imports/spreadsheet-limits'
import {
  contactImportCommitRequestSchema,
  contactImportPreviewResponseSchema,
} from './schemas/contact-import.schema'
import {
  contractImportCommitRequestSchema,
  contractImportPreviewResponseSchema,
} from './schemas/contract-import.schema'
import {
  propertyImportCommitRequestSchema,
  propertyImportPreviewResponseSchema,
} from './schemas/property-import.schema'
import {
  importCommitResponseSchema,
  spreadsheetUploadRequestSchema,
} from './schemas/import-result.schema'

const jsonError = { 'application/json': { schema: errorResponseSchema } }

const accessResponses = {
  401: { description: 'Access token ausente, inválido ou expirado.', content: jsonError },
  403: { description: 'Só o gestor da imobiliária (OWNER) importa planilhas.', content: jsonError },
}

function previewDocs(label: string, response: z.ZodTypeAny) {
  return {
    tags: ['Imports'],
    summary: `Confere a planilha de ${label} sem gravar nada`,
    description:
      'Requer autenticação (Bearer). Lê o CSV, aceita os cabeçalhos do modelo em português, ' +
      'inglês ou espanhol e devolve cada linha com os dados normalizados ou os motivos do erro.',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        required: true,
        content: { 'multipart/form-data': { schema: spreadsheetUploadRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Linhas conferidas, na ordem da planilha.',
        content: { 'application/json': { schema: response } },
      },
      400: {
        description: 'Arquivo ausente ou com aspas sem fechamento (SPREADSHEET_MALFORMED).',
        content: jsonError,
      },
      ...accessResponses,
      411: {
        description: 'Envio sem Content-Length (UPLOAD_LENGTH_REQUIRED).',
        content: jsonError,
      },
      413: { description: 'Planilha maior que 2 MiB (UPLOAD_TOO_LARGE).', content: jsonError },
      415: {
        description: 'Arquivo que não é CSV, como XLSX (SPREADSHEET_FORMAT_UNSUPPORTED).',
        content: jsonError,
      },
      422: {
        description:
          'Planilha vazia (SPREADSHEET_EMPTY), sem colunas obrigatórias ' +
          '(SPREADSHEET_COLUMNS_MISSING) ou acima do limite de linhas (SPREADSHEET_TOO_MANY_ROWS).',
        content: jsonError,
      },
    },
  }
}

function commitDocs(label: string, request: z.ZodTypeAny, outcomeRule: string) {
  return {
    tags: ['Imports'],
    summary: `Grava as linhas válidas de ${label}`,
    description:
      `Requer autenticação (Bearer). Recebe até ${importCommitMaxRows} linhas por vez, ` +
      `conferidas de novo. ${outcomeRule} Uma linha inválida no corpo recusa o envio inteiro (400); ` +
      'um erro ao gravar uma linha vira failed, com o código do erro, e não impede as outras.',
    security: [{ bearerAuth: [] }],
    request: {
      body: { required: true, content: { 'application/json': { schema: request } } },
    },
    responses: {
      200: {
        description: 'Resultado de cada linha: created, existing ou failed.',
        content: { 'application/json': { schema: importCommitResponseSchema } },
      },
      400: { description: 'Linhas inválidas ou mais que o limite por envio.', content: jsonError },
      ...accessResponses,
    },
  }
}

export function registerDataImportOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'post',
    path: '/imports/contacts/preview',
    ...previewDocs('contatos', contactImportPreviewResponseSchema),
  })
  registry.registerPath({
    method: 'post',
    path: '/imports/contacts',
    ...commitDocs(
      'contatos',
      contactImportCommitRequestSchema,
      'Um contato com e-mail já cadastrado no tenant fica como existing.',
    ),
  })
  registry.registerPath({
    method: 'post',
    path: '/imports/properties/preview',
    ...previewDocs('imóveis', propertyImportPreviewResponseSchema),
  })
  registry.registerPath({
    method: 'post',
    path: '/imports/properties',
    ...commitDocs(
      'imóveis',
      propertyImportCommitRequestSchema,
      'O código da planilha identifica o imóvel: reenviar o mesmo código no tenant fica como ' +
        'existing. O endereço é gravado sem latitude/longitude e o e-mail do ' +
        'proprietário precisa ser de um contato já cadastrado. Enquanto outro envio grava o ' +
        'mesmo código, a linha fica failed (IMPORT_ROW_IN_PROGRESS) e pode ser enviada de novo.',
    ),
  })
  registry.registerPath({
    method: 'post',
    path: '/imports/contracts/preview',
    ...previewDocs('contratos ativos', contractImportPreviewResponseSchema),
  })
  registry.registerPath({
    method: 'post',
    path: '/imports/contracts',
    ...commitDocs(
      'contratos ativos',
      contractImportCommitRequestSchema,
      'O código da planilha identifica o contrato: reenviar o mesmo código no tenant fica como ' +
        'existing. O código do imóvel precisa ser de um imóvel importado. O contrato entra ' +
        'ATIVO, sem pedir assinatura, com a mesma regra da ativação manual: imóvel de aluguel ' +
        'ganha as cobranças mensais do primeiro vencimento a partir de hoje (ou do início, se ' +
        'for depois) até o término e passa para alugado; imóvel de venda ou de venda e aluguel ' +
        'ganha uma única cobrança e passa para vendido. Enquanto outro envio grava o mesmo ' +
        'código, a linha fica failed (IMPORT_ROW_IN_PROGRESS) e pode ser enviada de novo.',
    ),
  })
}
