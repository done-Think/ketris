import sharp from 'sharp'

import { sanitizedImageEncodings, uploadedImageMaxPixels } from '../config/uploaded-images'
import type {
  SanitizedImage,
  SharpImageSanitizerOptions,
  UploadedImageFile,
} from '../types/uploaded-image'
import { ImageProcessingUnavailableError, isImageDecodeError } from './image-processing-error'
import { hasUploadedImageSignature } from './image-signatures'
import type { ImageSanitizer } from './image-sanitizer.port'
import { withStoredImageExtension } from './stored-image-filename'
import { isUploadedImageContentType } from './uploaded-image-content-type'

export class SharpImageSanitizer implements ImageSanitizer {
  constructor(
    private readonly options: SharpImageSanitizerOptions = { maxPixels: uploadedImageMaxPixels },
  ) {}

  async sanitize(file: UploadedImageFile): Promise<SanitizedImage | null> {
    if (!hasUploadedImageSignature(file.body)) return null
    try {
      const image = sharp(file.body, { limitInputPixels: this.options.maxPixels, failOn: 'error' })
      const metadata = await image.metadata()
      const detectedType = `image/${metadata.format}`
      if (!isUploadedImageContentType(detectedType) || (metadata.pages ?? 1) > 1) return null
      const encoding = sanitizedImageEncodings[detectedType]
      const body = await image.rotate().toFormat(encoding.format, encoding.options).toBuffer()
      return {
        filename: withStoredImageExtension(file.filename, encoding.contentType),
        contentType: encoding.contentType,
        body,
      }
    } catch (error) {
      if (isImageDecodeError(error)) return null
      throw new ImageProcessingUnavailableError(error)
    }
  }
}
