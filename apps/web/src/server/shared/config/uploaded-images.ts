import type {
  SanitizedImageEncoding,
  StoredImageContentType,
  UploadedImageContentType,
} from '../types/uploaded-image'

import {
  uploadedImageContentTypes,
  uploadedImageMaxBytes,
} from '@shared/contracts/images/uploaded-image-limits'

export { uploadedImageContentTypes, uploadedImageMaxBytes }
export const storedImageContentTypes = ['image/jpeg', 'image/webp'] as const
export const uploadedImageMultipartAllowanceBytes = 64 * 1024
export const uploadedImageMaxPixels = 50_000_000
export const uploadedImageTooLargeMessage = 'Imagem muito grande. O limite é 8MB.'
export const unsupportedImageFormatMessage =
  'O arquivo não foi enviado: use uma foto JPG, PNG ou WEBP.'
export const sanitizedImageUploadDescription =
  'O conteúdo é conferido: só imagens JPEG, PNG ou WebP válidas e estáticas são aceitas. ' +
  'A imagem é regravada na orientação correta e sem metadados (EXIF, inclusive GPS): ' +
  'JPEG continua JPEG, e PNG ou WebP viram WebP.'

export const sanitizedImageEncodings = {
  'image/jpeg': { contentType: 'image/jpeg', format: 'jpeg', options: { quality: 90 } },
  'image/png': { contentType: 'image/webp', format: 'webp', options: { lossless: true } },
  'image/webp': { contentType: 'image/webp', format: 'webp', options: { quality: 90 } },
} as const satisfies Record<UploadedImageContentType, SanitizedImageEncoding>

export const storedImageExtensions: Record<StoredImageContentType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
}
