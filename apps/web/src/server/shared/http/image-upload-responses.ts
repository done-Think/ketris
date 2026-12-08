import { errorResponseSchema } from '../schemas/error-response.schema'

const jsonError = { 'application/json': { schema: errorResponseSchema } }

export const imageUploadSizeResponses = {
  411: {
    description: 'Envio sem Content-Length (UPLOAD_LENGTH_REQUIRED). O arquivo não é lido.',
    content: jsonError,
  },
  413: {
    description: 'Envio maior que o limite de 8 MiB, recusado antes da leitura (UPLOAD_TOO_LARGE).',
    content: jsonError,
  },
}

export const imageProcessingUnavailableResponses = {
  503: {
    description:
      'Falha temporária ao processar a imagem (IMAGE_PROCESSING_UNAVAILABLE). Tente novamente em instantes.',
    content: jsonError,
  },
}
