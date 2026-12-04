import type { JpegOptions, WebpOptions } from 'sharp'

import type { storedImageContentTypes, uploadedImageContentTypes } from '../config/uploaded-images'

export type UploadedImageContentType = (typeof uploadedImageContentTypes)[number]

export type StoredImageContentType = (typeof storedImageContentTypes)[number]

export type SanitizedImageEncoding =
  | { contentType: 'image/jpeg'; format: 'jpeg'; options: JpegOptions }
  | { contentType: 'image/webp'; format: 'webp'; options: WebpOptions }

export interface UploadedImageFile {
  filename: string
  body: Uint8Array
}

export interface SanitizedImage {
  filename: string
  contentType: StoredImageContentType
  body: Buffer
}

export interface SharpImageSanitizerOptions {
  maxPixels: number
}
