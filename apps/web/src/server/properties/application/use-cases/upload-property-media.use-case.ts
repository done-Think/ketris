import {
  unsupportedImageFormatMessage,
  uploadedImageMaxBytes,
  uploadedImageTooLargeMessage,
} from '@server/shared/config/uploaded-images'
import { isUploadedImageContentType } from '@server/shared/images/uploaded-image-content-type'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import type { UploadPropertyMediaUseCaseInput } from '../../types/use-case-inputs'

import { assertCanEditProperties } from '../authorization'
import { PropertyMediaValidationError } from '../../domain/errors'
import type { PropertyMediaStoragePort } from '../ports/property-media-storage.port'

export class UploadPropertyMediaUseCase {
  constructor(
    private readonly mediaStorage: PropertyMediaStoragePort,
    private readonly images: ImageSanitizer,
  ) {}

  async execute(input: UploadPropertyMediaUseCaseInput) {
    assertCanEditProperties(input.actorRole)

    if (input.body.byteLength === 0) {
      throw new PropertyMediaValidationError('Arquivo vazio.')
    }

    if (input.body.byteLength > uploadedImageMaxBytes) {
      throw new PropertyMediaValidationError(uploadedImageTooLargeMessage)
    }

    if (!isUploadedImageContentType(input.contentType)) {
      throw new PropertyMediaValidationError(unsupportedImageFormatMessage)
    }

    const image = await this.images.sanitize({ filename: input.filename, body: input.body })
    if (!image) throw new PropertyMediaValidationError(unsupportedImageFormatMessage)

    return this.mediaStorage.upload({
      tenantId: input.actorTenantId,
      filename: image.filename,
      contentType: image.contentType,
      body: image.body,
    })
  }
}
