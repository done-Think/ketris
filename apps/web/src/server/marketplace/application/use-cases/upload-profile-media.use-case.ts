import {
  unsupportedImageFormatMessage,
  uploadedImageMaxBytes,
  uploadedImageTooLargeMessage,
} from '@server/shared/config/uploaded-images'
import { isUploadedImageContentType } from '@server/shared/images/uploaded-image-content-type'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import { ProfileMediaValidationError } from '../../domain/errors'
import { assertAgencyProfileAccess, assertBrokerProfileAccess } from '../authorization'
import type { ProfileMediaStoragePort } from '../ports/profile-media-storage.port'
import type { UploadProfileMediaUseCaseInput } from '../../types/use-case-inputs'

function buildKeyPrefix(input: UploadProfileMediaUseCaseInput): string {
  switch (input.target) {
    case 'broker-avatar':
      return `profiles/brokers/${input.actorId}/avatar-`
    case 'broker-banner':
      return `profiles/brokers/${input.actorId}/banner-`
    case 'agency-logo':
      return `profiles/agencies/${input.actorTenantId}/logo-`
    case 'agency-banner':
      return `profiles/agencies/${input.actorTenantId}/banner-`
  }
}

export class UploadProfileMediaUseCase {
  constructor(
    private readonly mediaStorage: ProfileMediaStoragePort,
    private readonly images: ImageSanitizer,
  ) {}

  async execute(input: UploadProfileMediaUseCaseInput) {
    if (input.target === 'broker-avatar' || input.target === 'broker-banner') {
      assertBrokerProfileAccess(input.actorRole, input.actorAccountType)
    } else {
      assertAgencyProfileAccess(input.actorRole)
    }

    if (input.body.byteLength === 0) {
      throw new ProfileMediaValidationError('Arquivo vazio.')
    }

    if (input.body.byteLength > uploadedImageMaxBytes) {
      throw new ProfileMediaValidationError(uploadedImageTooLargeMessage)
    }

    if (!isUploadedImageContentType(input.contentType)) {
      throw new ProfileMediaValidationError(unsupportedImageFormatMessage)
    }

    const image = await this.images.sanitize({ filename: input.filename, body: input.body })
    if (!image) throw new ProfileMediaValidationError(unsupportedImageFormatMessage)

    return this.mediaStorage.upload({
      keyPrefix: buildKeyPrefix(input),
      filename: image.filename,
      contentType: image.contentType,
      body: image.body,
    })
  }
}
