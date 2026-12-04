// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

let root: string
let storage: typeof import('../../storage/local-media-storage')

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'ketris-local-media-'))
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  vi.resetModules()
  storage = await import('../../storage/local-media-storage')
  vi.restoreAllMocks()
  const sibling = path.join(root, '.local', 'uploads', 'properties-x')
  await mkdir(sibling, { recursive: true })
  await writeFile(path.join(sibling, 'secret.jpg'), 'sibling file')
})

afterAll(() => rm(root, { recursive: true, force: true }))

describe('local media storage path check', () => {
  it('refuses a key that resolves to a sibling folder sharing the scope prefix', async () => {
    await expect(
      storage.readLocalUpload('properties', '../properties-x/secret.jpg'),
    ).rejects.toThrow('Caminho de mídia local inválido.')
    await expect(
      storage.writeLocalUpload('properties', '../properties-x/new.jpg', Buffer.from('x')),
    ).rejects.toThrow('Caminho de mídia local inválido.')
  })

  it('refuses a key that resolves to the scope folder itself', async () => {
    await expect(storage.readLocalUpload('properties', '.')).rejects.toThrow(
      'Caminho de mídia local inválido.',
    )
  })

  it('still writes and reads a key inside the scope folder', async () => {
    await storage.writeLocalUpload('properties', 'tenant-1/photo.jpg', Buffer.from('photo'))

    expect((await storage.readLocalUpload('properties', 'tenant-1/photo.jpg')).toString()).toBe(
      'photo',
    )
  })
})
