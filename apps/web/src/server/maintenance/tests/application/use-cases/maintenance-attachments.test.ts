import { ConflictError } from '@server/shared/errors'
import { unsupportedImageFormatMessage } from '@server/shared/config/uploaded-images'
import { createImageSanitizer } from '@server/shared/tests/fixtures/image-sanitizer'
import { describe, expect, it, vi } from 'vitest'
import { permissionsFor } from '../../../application/authorization'
import { UploadMaintenanceTicketAttachmentUseCase } from '../../../application/use-cases/upload-maintenance-ticket-attachment.use-case'
import {
  MaintenanceAttachmentValidationError,
  MaintenanceTicketNotFoundError,
} from '../../../domain/errors'
import { admin, renter, repository, ticket } from '../../fixtures/maintenance-ticket'

describe('Maintenance attachments', () => {
  it('blocks attachment uploads before storage access when unauthorized or terminal', async () => {
    const storage = { upload: vi.fn().mockResolvedValue({ url: 'file', contentType: 'image/png' }) }
    const input = {
      ...renter,
      ticketId: ticket.id,
      filename: 'photo.png',
      contentType: 'image/png',
      body: Buffer.from('photo'),
    }
    await expect(
      new UploadMaintenanceTicketAttachmentUseCase(
        repository({ status: 'RESOLVED' }),
        storage,
        createImageSanitizer(),
      ).execute(input),
    ).rejects.toBeInstanceOf(ConflictError)
    await expect(
      new UploadMaintenanceTicketAttachmentUseCase(
        repository(),
        storage,
        createImageSanitizer(),
      ).execute({
        ...input,
        actorId: 'other',
      }),
    ).rejects.toBeInstanceOf(MaintenanceTicketNotFoundError)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it.each([
    { body: Buffer.alloc(0), contentType: 'image/png' },
    { body: Buffer.alloc(8 * 1024 * 1024 + 1), contentType: 'image/png' },
    { body: Buffer.from('text'), contentType: 'text/plain' },
  ])('keeps attachment format and size validation', async (invalid) => {
    const storage = { upload: vi.fn() }
    const useCase = new UploadMaintenanceTicketAttachmentUseCase(
      repository(),
      storage,
      createImageSanitizer(),
    )
    await expect(
      useCase.execute({ ...renter, ticketId: ticket.id, filename: 'photo.png', ...invalid }),
    ).rejects.toBeInstanceOf(MaintenanceAttachmentValidationError)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejects content that is not an image and stores the sanitized image of a real one', async () => {
    const storage = {
      upload: vi.fn().mockResolvedValue({ url: 'file', contentType: 'image/webp' }),
    }
    const input = {
      ...renter,
      ticketId: ticket.id,
      filename: 'photo.png',
      contentType: 'image/png',
      body: Buffer.from('<html></html>'),
    }
    const rejecting = createImageSanitizer(null)
    await expect(
      new UploadMaintenanceTicketAttachmentUseCase(repository(), storage, rejecting).execute(input),
    ).rejects.toThrow(new MaintenanceAttachmentValidationError(unsupportedImageFormatMessage))
    expect(rejecting.sanitize).toHaveBeenCalledWith({ filename: 'photo.png', body: input.body })
    expect(storage.upload).not.toHaveBeenCalled()

    const clean = {
      filename: 'photo.webp',
      contentType: 'image/webp',
      body: Buffer.from('clean'),
    } as const
    const repo = repository()
    await new UploadMaintenanceTicketAttachmentUseCase(
      repo,
      storage,
      createImageSanitizer(clean),
    ).execute(input)
    expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining(clean))
    expect(repo.addAttachment).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ name: 'photo.png' }),
    )
  })

  it('allows linked renter to attach even on calls opened by admin', async () => {
    const repo = repository({ openedById: 'admin' })
    const storage = { upload: vi.fn().mockResolvedValue({ url: 'file', contentType: 'image/png' }) }
    await new UploadMaintenanceTicketAttachmentUseCase(
      repo,
      storage,
      createImageSanitizer(),
    ).execute({
      ...renter,
      ticketId: ticket.id,
      filename: 'photo.png',
      contentType: 'image/png',
      body: Buffer.from('photo'),
    })
    expect(repo.addAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ id: ticket.id }),
      expect.objectContaining({ authorId: 'renter', url: 'file' }),
    )
  })

  it('denies collaboration on archived calls, including admin', () => {
    expect(permissionsFor(admin, { ...ticket, deletedAt: new Date() }).collaborate).toBe(false)
  })
})
