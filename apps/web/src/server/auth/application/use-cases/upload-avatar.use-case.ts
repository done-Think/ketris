import {
  AccountDeactivatedError,
  AvatarValidationError,
  UserNotFoundError,
} from '../../domain/errors'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import { isUploadedImageContentType } from '@server/shared/images/uploaded-image-content-type'
import { uploadedImageMaxBytes } from '@server/shared/config/uploaded-images'
import type { UploadAvatarInput } from '../../types/avatar'
import type { UserRepository } from '../ports/user-repository.port'
import type { AvatarStorage } from '../ports/avatar-storage.port'

export class UploadAvatarUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly storage: AvatarStorage,
    private readonly images: ImageSanitizer,
  ) {}

  async execute(input: UploadAvatarInput) {
    const user = await this.users.findById(input.actorId)
    if (!user || user.tenantId !== input.actorTenantId) throw new UserNotFoundError()
    if (!user.active) throw new AccountDeactivatedError()
    if (
      !isUploadedImageContentType(input.contentType) ||
      input.body.byteLength === 0 ||
      input.body.byteLength > uploadedImageMaxBytes
    ) {
      throw new AvatarValidationError()
    }
    const image = await this.images.sanitize({ filename: input.filename, body: input.body })
    if (!image) throw new AvatarValidationError()
    return this.storage.upload({
      tenantId: user.tenantId,
      userId: user.id,
      filename: image.filename,
      contentType: image.contentType,
      body: image.body,
    })
  }
}
