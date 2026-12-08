import { describe, expect, it, vi } from 'vitest'

import { unsupportedImageFormatMessage } from '@server/shared/config/uploaded-images'
import { createImageSanitizer, sanitizedJpeg } from '@server/shared/tests/fixtures/image-sanitizer'

import { PropertyMediaValidationError } from '../../../domain/errors'
import type { PropertyMediaStoragePort } from '../../../application/ports/property-media-storage.port'
import { UploadPropertyMediaUseCase } from '../../../application/use-cases/upload-property-media.use-case'

function createStorage(overrides?: Partial<PropertyMediaStoragePort>): PropertyMediaStoragePort {
  return {
    upload: vi.fn().mockResolvedValue({
      url: '/api/properties/media/properties/tenant-1/uuid-photo.jpg',
      contentType: 'image/jpeg',
    }),
    ...overrides,
  }
}

const baseInput = {
  actorTenantId: 'tenant-1',
  actorRole: 'AGENT' as const,
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
  body: Buffer.from('fake-image-bytes'),
}

describe('UploadPropertyMediaUseCase', () => {
  it('uploads a valid image and returns the storage result', async () => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    const result = await useCase.execute(baseInput)

    expect(storage.upload).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      filename: 'photo.jpg',
      contentType: 'image/jpeg',
      body: sanitizedJpeg.body,
    })
    expect(result.url).toBe('/api/properties/media/properties/tenant-1/uuid-photo.jpg')
  })

  it('bloqueia RENTER ao tentar enviar mídia', async () => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, actorRole: 'RENTER' })).rejects.toThrow(
      'Só a equipe da imobiliária e o proprietário gerenciam imóveis.',
    )
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita arquivo vazio', async () => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, body: Buffer.alloc(0) })).rejects.toThrow(
      PropertyMediaValidationError,
    )
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita arquivo maior que 8MB', async () => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    await expect(
      useCase.execute({ ...baseInput, body: Buffer.alloc(9 * 1024 * 1024) }),
    ).rejects.toThrow(PropertyMediaValidationError)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita formato não suportado', async () => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, contentType: 'application/pdf' })).rejects.toThrow(
      PropertyMediaValidationError,
    )
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it.each(['image/jpeg', 'image/png', 'image/webp'])('aceita o formato %s', async (contentType) => {
    const storage = createStorage()
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, contentType })).resolves.toBeDefined()
  })

  it('rejeita conteúdo que não é imagem mesmo com tipo de imagem informado', async () => {
    const storage = createStorage()
    const images = createImageSanitizer(null)
    const useCase = new UploadPropertyMediaUseCase(storage, images)

    await expect(useCase.execute(baseInput)).rejects.toThrow(
      new PropertyMediaValidationError(unsupportedImageFormatMessage),
    )
    expect(images.sanitize).toHaveBeenCalledWith({
      filename: baseInput.filename,
      body: baseInput.body,
    })
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('grava a imagem limpa, com o nome e o tipo detectados, não o arquivo enviado', async () => {
    const storage = createStorage()
    const clean = {
      filename: 'photo.webp',
      contentType: 'image/webp',
      body: Buffer.from('clean'),
    } as const
    const useCase = new UploadPropertyMediaUseCase(storage, createImageSanitizer(clean))

    await useCase.execute({ ...baseInput, contentType: 'image/jpeg' })

    expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining(clean))
  })

  it.each([
    { actorRole: 'RENTER' as const },
    { contentType: 'application/pdf' },
    { body: Buffer.alloc(0) },
  ])('não abre o arquivo quando a entrada já é recusada: %j', async (invalid) => {
    const images = createImageSanitizer()
    const useCase = new UploadPropertyMediaUseCase(createStorage(), images)

    await expect(useCase.execute({ ...baseInput, ...invalid })).rejects.toThrow()
    expect(images.sanitize).not.toHaveBeenCalled()
  })
})
