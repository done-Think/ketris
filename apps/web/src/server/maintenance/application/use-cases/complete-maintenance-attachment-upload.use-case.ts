import { unsupportedImageFormatMessage } from '@server/shared/config/uploaded-images'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import {
  MaintenanceAttachmentValidationError,
  MaintenanceTicketNotFoundError,
} from '../../domain/errors'
import { assertPermission } from '../../domain/maintenance-policy'
import type { CompleteMaintenanceUploadInput } from '../../types/maintenance-upload'
import {
  maintenanceAttachmentKey,
  maintenanceSanitizedAttachmentKey,
} from '../maintenance-attachment-key'
import { loadTicket } from '../maintenance-ticket-context'
import type {
  MaintenanceDirectUploadStorage,
  MaintenanceUploadTickets,
} from '../ports/maintenance-direct-upload.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'

export class CompleteMaintenanceAttachmentUploadUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly storage: MaintenanceDirectUploadStorage,
    private readonly tickets: MaintenanceUploadTickets,
    private readonly images: ImageSanitizer,
  ) {}
  async execute(input: CompleteMaintenanceUploadInput) {
    const ticket = await loadTicket(this.repository, input, input.ticketId)
    assertPermission(input, ticket, 'collaborate')
    const descriptor = await this.tickets.verify(input.token)
    if (
      descriptor.actorId !== input.actorId ||
      descriptor.ticketId !== ticket.id ||
      descriptor.tenantId !== ticket.tenantId
    )
      throw new MaintenanceTicketNotFoundError()
    const linked = await this.repository.findUploadedAttachment(ticket, descriptor.uploadId)
    if (linked) return linked
    const key = maintenanceAttachmentKey(descriptor)
    const stored = await this.storage.inspect(key)
    if (
      stored.size !== descriptor.size ||
      stored.contentType !== descriptor.contentType ||
      stored.sha256 !== descriptor.sha256
    )
      throw new MaintenanceAttachmentValidationError('O arquivo enviado diverge da autorização.')
    const image = await this.images.sanitize({
      filename: descriptor.filename,
      body: await this.storage.read(key),
    })
    if (!image) {
      await this.storage.remove(key)
      throw new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage)
    }
    const sanitizedKey = maintenanceSanitizedAttachmentKey(descriptor, image)
    await this.storage.store(sanitizedKey, image)
    const attachment = await this.repository.addAttachment(ticket, {
      uploadId: descriptor.uploadId,
      name: descriptor.filename,
      url: `/api/maintenance/media/${sanitizedKey}`,
      authorId: input.actorId,
      authorName: input.actorName,
    })
    await this.storage.remove(key)
    return attachment
  }
}
