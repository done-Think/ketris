// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompleteMaintenanceAttachmentUploadUseCase } from '../../../application/use-cases/complete-maintenance-attachment-upload.use-case'
import { PrepareMaintenanceAttachmentUploadUseCase } from '../../../application/use-cases/prepare-maintenance-attachment-upload.use-case'
import { MAINTENANCE_ATTACHMENT_MAX_BYTES } from '@shared/contracts/maintenance/attachment-limits'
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
const sanitizedKey = 'maintenance/tenant-1/clean/00000000-0000-4000-8000-000000000001-repair.webp'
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
      }),
      read: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      store: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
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
  it('refuses to link a stored file whose content is not an image and deletes it', async () => {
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
    expect(p.storage.store).not.toHaveBeenCalled()
    expect(p.storage.remove).toHaveBeenCalledWith(storedKey)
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
        url: `/api/maintenance/media/${sanitizedKey}`,
        authorId: renter.actorId,
        authorName: renter.actorName,
      },
    )
  })
  it('stores the sanitized image outside the upload key, links it and only then deletes the original', async () => {
    const p = ports()
    await new CompleteMaintenanceAttachmentUploadUseCase(
      p.repository,
      p.storage,
      p.tickets,
      p.images,
    ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' })
    expect(sanitizedKey).not.toBe(storedKey)
    expect(p.storage.store).toHaveBeenCalledWith(sanitizedKey, cleanImage)
    expect(p.storage.remove).toHaveBeenCalledOnce()
    expect(p.storage.remove).toHaveBeenCalledWith(storedKey)
    const linked = vi.mocked(p.repository.addAttachment).mock.invocationCallOrder[0]
    expect(p.storage.store.mock.invocationCallOrder[0]).toBeLessThan(linked)
    expect(p.storage.remove.mock.invocationCallOrder[0]).toBeGreaterThan(linked)
  })
  it('keeps the original upload when linking fails so the confirmation can be retried', async () => {
    const p = ports()
    vi.mocked(p.repository.addAttachment).mockRejectedValue(new Error('database'))
    await expect(
      new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        p.images,
      ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' }),
    ).rejects.toThrow('database')
    expect(p.storage.remove).not.toHaveBeenCalled()
  })
  it('returns the attachment already linked to the upload without touching the storage again', async () => {
    const p = ports()
    const linked = {
      id: 'attachment-1',
      ticketId: 'ticket-1',
      name: 'repair.png',
      url: `/api/maintenance/media/${sanitizedKey}`,
      createdAt: new Date(0),
    }
    vi.mocked(p.repository.findUploadedAttachment).mockResolvedValue(linked)
    expect(
      await new CompleteMaintenanceAttachmentUploadUseCase(
        p.repository,
        p.storage,
        p.tickets,
        p.images,
      ).execute({ ...renter, ticketId: 'ticket-1', token: 'signed-upload' }),
    ).toBe(linked)
    expect(p.repository.findUploadedAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ticket-1' }),
      descriptor.uploadId,
    )
    expect(p.storage.inspect).not.toHaveBeenCalled()
    expect(p.images.sanitize).not.toHaveBeenCalled()
    expect(p.storage.store).not.toHaveBeenCalled()
    expect(p.storage.remove).not.toHaveBeenCalled()
    expect(p.repository.addAttachment).not.toHaveBeenCalled()
  })
})
