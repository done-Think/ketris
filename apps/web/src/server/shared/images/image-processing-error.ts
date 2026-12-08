import { AppError } from '../errors'

const imageDecodeErrorPattern =
  /^(input buffer|input image exceeds|vipsjpeg:|vipspng:|webp:|webp2vips:|jpeg2vips:|png2vips:)/i

export function isImageDecodeError(error: unknown) {
  return error instanceof Error && imageDecodeErrorPattern.test(error.message)
}

export class ImageProcessingUnavailableError extends AppError {
  constructor(cause: unknown) {
    super('Não foi possível processar a imagem agora. Tente novamente em instantes.', {
      status: 503,
      code: 'IMAGE_PROCESSING_UNAVAILABLE',
      cause,
    })
  }
}
