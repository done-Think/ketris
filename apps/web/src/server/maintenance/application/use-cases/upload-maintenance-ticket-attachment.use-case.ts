import {
  unsupportedImageFormatMessage,
  uploadedImageTooLargeMessage,
} from '@server/shared/config/uploaded-images'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import { isUploadedImageContentType } from '@server/shared/images/uploaded-image-content-type'
import { MAINTENANCE_ATTACHMENT_MAX_BYTES } from '@shared/contracts/maintenance/attachment-limits'
import { MaintenanceAttachmentValidationError } from '../../domain/errors'
import type { MaintenanceAttachmentStoragePort } from '../../types/maintenance-attachment-storage'
import type { MaintenanceAttachment } from '../../types/maintenance-ticket'
import type { UploadMaintenanceTicketAttachmentInput } from '../../types/use-case-inputs'
import { assertPermission } from '../authorization'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import { loadTicket } from '../workflow'

export class UploadMaintenanceTicketAttachmentUseCase {
  constructor(
    private readonly maintenanceTicketRepository: MaintenanceTicketRepository,
    private readonly attachmentStorage: MaintenanceAttachmentStoragePort,
    private readonly images: ImageSanitizer,
  ) {}

  async execute(input: UploadMaintenanceTicketAttachmentInput): Promise<MaintenanceAttachment> {
    const existing = await loadTicket(this.maintenanceTicketRepository, input, input.ticketId)
    assertPermission(input, existing, 'collaborate')

    if (input.body.byteLength === 0) {
      throw new MaintenanceAttachmentValidationError('Arquivo vazio.')
    }

    if (input.body.byteLength > MAINTENANCE_ATTACHMENT_MAX_BYTES) {
      throw new MaintenanceAttachmentValidationError(uploadedImageTooLargeMessage)
    }

    if (!isUploadedImageContentType(input.contentType)) {
      throw new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage)
    }

    const image = await this.images.sanitize({ filename: input.filename, body: input.body })
    if (!image) throw new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage)

    const uploaded = await this.attachmentStorage.upload({
      tenantId: existing.tenantId,
      filename: image.filename,
      contentType: image.contentType,
      body: image.body,
    })

    return this.maintenanceTicketRepository.addAttachment(existing, {
      name: input.filename,
      url: uploaded.url,
      authorId: input.actorId,
      authorName: input.actorName,
    })
  }
}
