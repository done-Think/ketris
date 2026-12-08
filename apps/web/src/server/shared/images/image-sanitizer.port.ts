import type { SanitizedImage, UploadedImageFile } from '../types/uploaded-image'

export interface ImageSanitizer {
  sanitize(file: UploadedImageFile): Promise<SanitizedImage | null>
}
