import { describe, expect, it, vi } from 'vitest'

import { unsupportedImageFormatMessage } from '@server/shared/config/uploaded-images'
import { createImageSanitizer, sanitizedJpeg } from '@server/shared/tests/fixtures/image-sanitizer'

import { ProfileMediaValidationError } from '../../../domain/errors'
import type { ProfileMediaStoragePort } from '../../../application/ports/profile-media-storage.port'
import { UploadProfileMediaUseCase } from '../../../application/use-cases/upload-profile-media.use-case'

function createStorage(overrides?: Partial<ProfileMediaStoragePort>): ProfileMediaStoragePort {
  return {
    read: vi.fn(),
    upload: vi.fn().mockResolvedValue({
      url: '/api/marketplace/media/profiles/brokers/user-1/uuid-photo.jpg',
      contentType: 'image/jpeg',
    }),
    ...overrides,
  }
}

const baseInput = {
  actorId: 'user-1',
  actorTenantId: 'tenant-1',
  actorRole: 'AGENT' as const,
  target: 'broker-avatar' as const,
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
  body: Buffer.from('fake-image-bytes'),
}

describe('UploadProfileMediaUseCase', () => {
  it('faz upload de uma imagem válida de corretor e devolve a URL', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    const result = await useCase.execute(baseInput)

    expect(storage.upload).toHaveBeenCalledWith({
      keyPrefix: 'profiles/brokers/user-1/avatar-',
      filename: 'photo.jpg',
      contentType: 'image/jpeg',
      body: sanitizedJpeg.body,
    })
    expect(result.url).toBe('/api/marketplace/media/profiles/brokers/user-1/uuid-photo.jpg')
  })

  it.each([
    ['broker-avatar', 'profiles/brokers/user-1/avatar-'],
    ['broker-banner', 'profiles/brokers/user-1/banner-'],
  ] as const)('usa o prefixo certo para %s', async (target, expectedPrefix) => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await useCase.execute({ ...baseInput, target })

    expect(storage.upload).toHaveBeenCalledWith(
      expect.objectContaining({ keyPrefix: expectedPrefix }),
    )
  })

  it.each([
    ['agency-logo', 'profiles/agencies/tenant-1/logo-'],
    ['agency-banner', 'profiles/agencies/tenant-1/banner-'],
  ] as const)('usa o prefixo certo para %s', async (target, expectedPrefix) => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await useCase.execute({ ...baseInput, actorRole: 'OWNER', target })

    expect(storage.upload).toHaveBeenCalledWith(
      expect.objectContaining({ keyPrefix: expectedPrefix }),
    )
  })

  it('bloqueia quem não é AGENT de enviar mídia de corretor', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(
      useCase.execute({ ...baseInput, actorRole: 'OWNER', target: 'broker-avatar' }),
    ).rejects.toThrow('Só corretores')
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('bloqueia quem não é OWNER de enviar mídia de imobiliária', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(
      useCase.execute({ ...baseInput, actorRole: 'AGENT', target: 'agency-logo' }),
    ).rejects.toThrow('Só administradores')
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita arquivo vazio', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, body: Buffer.alloc(0) })).rejects.toThrow(
      ProfileMediaValidationError,
    )
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita arquivo maior que 8MB', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(
      useCase.execute({ ...baseInput, body: Buffer.alloc(9 * 1024 * 1024) }),
    ).rejects.toThrow(ProfileMediaValidationError)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('rejeita formato não suportado', async () => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, contentType: 'application/pdf' })).rejects.toThrow(
      ProfileMediaValidationError,
    )
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it.each(['image/jpeg', 'image/png', 'image/webp'])('aceita o formato %s', async (contentType) => {
    const storage = createStorage()
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer())

    await expect(useCase.execute({ ...baseInput, contentType })).resolves.toBeDefined()
  })

  it('rejeita conteúdo que não é imagem mesmo com tipo de imagem informado', async () => {
    const storage = createStorage()
    const images = createImageSanitizer(null)
    const useCase = new UploadProfileMediaUseCase(storage, images)

    await expect(useCase.execute(baseInput)).rejects.toThrow(
      new ProfileMediaValidationError(unsupportedImageFormatMessage),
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
    const useCase = new UploadProfileMediaUseCase(storage, createImageSanitizer(clean))

    await useCase.execute({ ...baseInput, contentType: 'image/jpeg' })

    expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining(clean))
  })

  it.each([
    { actorRole: 'OWNER' as const },
    { contentType: 'text/html' },
    { body: Buffer.alloc(0) },
  ])('não abre o arquivo quando a entrada já é recusada: %j', async (invalid) => {
    const images = createImageSanitizer()
    const useCase = new UploadProfileMediaUseCase(createStorage(), images)

    await expect(useCase.execute({ ...baseInput, ...invalid })).rejects.toThrow()
    expect(images.sanitize).not.toHaveBeenCalled()
  })
})
