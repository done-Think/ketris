// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompleteMaintenanceAttachmentUploadUseCase } from '../../../application/use-cases/complete-maintenance-attachment-upload.use-case'
import { PrepareMaintenanceAttachmentUploadUseCase } from '../../../application/use-cases/prepare-maintenance-attachment-upload.use-case'
import { MAINTENANCE_ATTACHMENT_MAX_BYTES } from '../../../config/attachment-limits'
import {
  MaintenanceAttachmentValidationError,
  MaintenanceTicketNotFoundError,
} from '../../../domain/errors'
import { unsupportedImageFormatMessage } from '@server/shared/config/uploaded-images'
import { createImageSanitizer } from '@server/shared/tests/fixtures/image-sanitizer'
import { renter, repository } from '../../fixtures/maintenance-ticket'

const cleanImage = {
  filename: 'repair.webp',
  contentType: 'image/webp',
  body: Buffer.from('clean'),
} as const
const storedKey = 'maintenance/tenant-1/00000000-0000-4000-8000-000000000001-repair.png'
const descriptor = {
  uploadId: '00000000-0000-4000-8000-000000000001',
  actorId: 'renter',
  tenantId: 'tenant-1',
  ticketId: 'ticket-1',
  filename: 'repair.png',
  contentType: 'image/png',
  size: 1024,
  sha256: 'a'.repeat(64),
}
function ports() {
  return {
    repository: repository(),
    storage: {
      uploadLocation: vi
        .fn()
        .mockResolvedValue({ url: 'https://storage.example.test/upload', headers: {} }),
      inspect: vi.fn().mockResolvedValue({
        size: descriptor.size,
        contentType: descriptor.contentType,
        sha256: descriptor.sha256,
        sanitizedFromSha256: null,
      }),
      read: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      replace: vi.fn().mockResolvedValue(undefined),
    },
    images: createImageSanitizer(cleanImage),
    tickets: {
      issue: vi.fn().mockResolvedValue('signed-upload'),
      verify: vi.fn().mockResolvedValue(descriptor),
    },
    ids: { generate: () => descriptor.uploadId },
  }
}
describe('Maintenance direct attachment authorization', () => {
  beforeEach(() => vi.clearAllMocks())
  it('authorizes 8 MB using the linked ticket tenant instead of a shared renter account tenant', async () => {
    const p = ports()
    const { filename, contentType, sha256 } = descriptor
    await new PrepareMaintenanceAttachmentUploadUseCase(
      p.repository,
      p.storage,
      p.tickets,
      p.ids,
    ).execute({
      ...renter,
      actorTenantId: 'shared',
      ticketId: 'ticket-1',
      filename,
      contentType,
      sha256,
      size: MAINTENANCE_ATTACHMENT_MAX_BYTES,
    })
    expect(p.tickets.issue).toHaveBeenCalledWith({
      ...descriptor,
      size: MAINTENANCE_ATTACHMENT_MAX_BYTES,
    })
    expect(p.storage.uploadLocation).toHaveBeenCalledWith(
      expect.stringMatching(/^maintenance\/tenant-1\//),
      { ...descriptor, size: MAINTENANCE_ATTACHMENT_MAX_BYTES },
    )
  })
  it.each([0, MAINTENANCE_ATTACHMENT_MAX_BYTES + 1])(
    'refuses an invalid byte count before granting storage access: %s',
    async (size) => {
      const p = ports()
      await expect(
        new PrepareMaintenanceAttachmentUploadUseCase(
          p.repository,
          p.storage,
          p.tickets,
          p.ids,
        ).execute({ ...renter, ...descriptor, size }),
      ).rejects.toBeInstanceOf(MaintenanceAttachmentValidationError)
      expect(p.tickets.issue).not.toHaveBeenCalled()
      expect(p.storage.uploadLocation).not.toHaveBeenCalled()
    },
  )
  it('refuses reading or completing an upload that belongs to another user, ticket or agency', async () => {
    for (const changed of [
      { actorId: 'another-user' },
      { ticketId: 'another-ticket' },
      { tenantId: 'another-agency' },
    ]) {
      const p = ports()
      p.tickets.verify.mockResolvedValue({ ...descriptor, ...changed })
      await expect(
        new CompleteMaintenanceAttachmentUploadUseCase(
          p.repository,
          p.storage,
          p.tickets,
          p.images,
        ).execute({
          ...renter,
          ticketId: 'ticket-1',
          token: 'signed-upload',
        }),
      ).rejects.toBeInstanceOf(MaintenanceTicketNotFoundError)
      expect(p.storage.inspect).not.toHaveBeenCalled()
      expect(p.storage.read).not.toHaveBeenCalled()
      expect(p.repository.addAttachment).not.toHaveBeenCalled()
    }
  })
  it('revalidates collaboration after the file was uploaded', async () => {
    const p = ports()
    const tickets = repository({ status: 'RESOLVED' })
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        tickets,
        p.storage,
        p.tickets,
        p.images,
      ).execute({
        ...renter,
        ticketId: 'ticket-1',
        token: 'signed-upload',
      }),
    ).rejects.toBeDefined()
    expect(p.tickets.verify).not.toHaveBeenCalled()
    expect(p.storage.inspect).not.toHaveBeenCalled()
  })
  it.each([
    { size: 2048 },
    { contentType: 'text/html' },
    { sha256: 'b'.repeat(64) },
    { sha256: null },
  ])('refuses changed storage metadata: %j', async (changed) => {
    const p = ports()
    p.storage.inspect.mockResolvedValue({ ...descriptor, ...changed } as never)
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        p.images,
      ).execute({
        ...renter,
        ticketId: 'ticket-1',
        token: 'signed-upload',
      }),
    ).rejects.toBeInstanceOf(MaintenanceAttachmentValidationError)
    expect(p.storage.read).not.toHaveBeenCalled()
    expect(p.repository.addAttachment).not.toHaveBeenCalled()
  })
  it('refuses to link a stored file whose content is not an image', async () => {
    const p = ports()
    const images = createImageSanitizer(null)
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        images,
      ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' }),
    ).rejects.toThrow(new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage))
    expect(p.storage.read).toHaveBeenCalledWith(storedKey)
    expect(images.sanitize).toHaveBeenCalledWith({
      filename: 'repair.png',
      body: new Uint8Array([1, 2, 3]),
    })
    expect(p.storage.replace).not.toHaveBeenCalled()
    expect(p.repository.addAttachment).not.toHaveBeenCalled()
  })
  it('records only the private API URL after storage integrity and authorization succeed', async () => {
    const p = ports()
    await new CompleteMaintenanceAttachmentUploadUseCase(
      p.repository,
      p.storage,
      p.tickets,
      p.images,
    ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' })
    expect(p.repository.addAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ticket-1' }),
      {
        uploadId: descriptor.uploadId,
        name: 'repair.png',
        url: `/api/maintenance/media/maintenance/tenant-1/${descriptor.uploadId}-repair.png`,
        authorId: renter.actorId,
        authorName: renter.actorName,
      },
    )
  })
  it('replaces the stored object with the sanitized image before linking it', async () => {
    const p = ports()
    await new CompleteMaintenanceAttachmentUploadUseCase(
      p.repository,
      p.storage,
      p.tickets,
      p.images,
    ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' })
    expect(p.storage.replace).toHaveBeenCalledWith(storedKey, cleanImage, descriptor.sha256)
    expect(p.storage.replace.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(p.repository.addAttachment).mock.invocationCallOrder[0],
    )
  })
  it('links a retried confirmation without replacing the already sanitized object again', async () => {
    const p = ports()
    p.storage.inspect.mockResolvedValue({
      size: 321,
      contentType: 'image/webp',
      sha256: null,
      sanitizedFromSha256: descriptor.sha256,
    })
    await new CompleteMaintenanceAttachmentUploadUseCase(
      p.repository,
      p.storage,
      p.tickets,
      p.images,
    ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' })
    expect(p.images.sanitize).toHaveBeenCalledTimes(1)
    expect(p.storage.replace).not.toHaveBeenCalled()
    expect(p.repository.addAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ticket-1' }),
      expect.objectContaining({ uploadId: descriptor.uploadId }),
    )
  })
  it('still validates the content of an object marked as sanitized', async () => {
    const p = ports()
    p.storage.inspect.mockResolvedValue({
      size: 321,
      contentType: 'image/webp',
      sha256: null,
      sanitizedFromSha256: descriptor.sha256,
    })
    const images = createImageSanitizer(null)
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        images,
      ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' }),
    ).rejects.toThrow(new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage))
    expect(p.repository.addAttachment).not.toHaveBeenCalled()
  })
  it('does not trust a sanitized mark that belongs to another upload', async () => {
    const p = ports()
    p.storage.inspect.mockResolvedValue({
      size: 321,
      contentType: 'image/webp',
      sha256: null,
      sanitizedFromSha256: 'b'.repeat(64),
    })
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        p.images,
      ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' }),
    ).rejects.toThrow(
      new MaintenanceAttachmentValidationError('O arquivo enviado diverge da autorização.'),
    )
    expect(p.storage.read).not.toHaveBeenCalled()
    expect(p.storage.replace).not.toHaveBeenCalled()
  })
})
