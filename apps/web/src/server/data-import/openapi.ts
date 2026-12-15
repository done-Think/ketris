import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'
import type { z } from 'zod'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'
import { contactImportPreviewResponseSchema } from './schemas/contact-import.schema'
import { spreadsheetUploadRequestSchema } from './schemas/import-result.schema'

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

export function registerDataImportOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'post',
    path: '/imports/contacts/preview',
    ...previewDocs('contatos', contactImportPreviewResponseSchema),
  })
}
