import type {
  SanitizedImageEncoding,
  StoredImageContentType,
  UploadedImageContentType,
} from '../types/uploaded-image'

export const uploadedImageContentTypes = ['image/jpeg', 'image/png', 'image/webp'] as const
export const storedImageContentTypes = ['image/jpeg', 'image/webp'] as const
export const uploadedImageMaxPixels = 50_000_000

export const sanitizedImageEncodings = {
  'image/jpeg': { contentType: 'image/jpeg', format: 'jpeg', options: { quality: 90 } },
  'image/png': { contentType: 'image/webp', format: 'webp', options: { lossless: true } },
  'image/webp': { contentType: 'image/webp', format: 'webp', options: { quality: 90 } },
} as const satisfies Record<UploadedImageContentType, SanitizedImageEncoding>

export const storedImageExtensions: Record<StoredImageContentType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
}
