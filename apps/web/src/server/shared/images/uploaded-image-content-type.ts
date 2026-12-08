import { uploadedImageContentTypes } from '../config/uploaded-images'
import type { UploadedImageContentType } from '../types/uploaded-image'

export function isUploadedImageContentType(value: string): value is UploadedImageContentType {
  return uploadedImageContentTypes.some((contentType) => contentType === value)
}
