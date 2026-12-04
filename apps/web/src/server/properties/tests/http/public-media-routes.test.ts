import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as avatarMedia } from '@/app/api/auth/media/[...key]/route'
import { GET as propertyMedia } from '@/app/api/properties/media/[...key]/route'
import { GET as profileMedia } from '@/app/api/marketplace/media/[...key]/route'
import {
  s3BodyFailingMidStream,
  streamingOnlyS3Body,
} from '@server/shared/tests/fixtures/streaming-only-s3-body'

const { send, readLocalUpload, useLocal } = vi.hoisted(() => ({
  send: vi.fn(),
  readLocalUpload: vi.fn(),
  useLocal: vi.fn(() => false),
}))

vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => ({ send }),
  getUploadsBucketName: () => 'uploads',
  shouldUseLocalUploadsStorage: useLocal,
}))
vi.mock('@server/shared/storage/local-media-storage', () => ({
  readLocalUpload,
  getContentTypeFromMediaKey: () => 'image/jpeg',
}))

const request = new NextRequest('http://localhost/api/properties/media/key')

beforeEach(() => {
  vi.clearAllMocks()
  useLocal.mockReturnValue(false)
  send.mockResolvedValue({
    Body: streamingOnlyS3Body([1, 2, 3]),
    ContentType: 'image/jpeg',
    ContentLength: 3,
  })
})

describe.each([
  {
    name: 'avatars',
    handler: avatarMedia,
    allowed: ['avatars', 'tenant-1', 'user-1', 'avatar.png'],
  },
  { name: 'properties', handler: propertyMedia, allowed: ['properties', 'tenant-1', 'photo.jpg'] },
  {
    name: 'profiles',
    handler: profileMedia,
    allowed: ['profiles', 'brokers', 'user-1', 'avatar.jpg'],
  },
])('public $name media', ({ handler, allowed }) => {
  it.each([
    ['maintenance', 'tenant-1', 'private.jpg'],
    ['properties-other', 'tenant-1', 'photo.jpg'],
    ['properties'],
    ['profiles', 'private', 'tenant-1', 'file.jpg'],
    [],
  ])('rejects keys outside its scope: %j', async (...key) => {
    const response = await handler(request, { params: Promise.resolve({ key }) })
    expect(response.status).toBe(404)
    expect(send).not.toHaveBeenCalled()
    expect(readLocalUpload).not.toHaveBeenCalled()
  })

  it.each(['..', '.', '', '%2e%2e', '..\\secret', '../secret'])(
    'rejects unsafe segments: %s',
    async (segment) => {
      const response = await handler(request, {
        params: Promise.resolve({ key: [...allowed.slice(0, -1), segment] }),
      })
      expect(response.status).toBe(404)
      expect(send).not.toHaveBeenCalled()
    },
  )

  it('serves an allowed image from storage', async () => {
    const response = await handler(request, { params: Promise.resolve({ key: allowed }) })
    expect(response.status).toBe(200)
    expect(send.mock.calls[0][0].input.Key).toBe(allowed.join('/'))
    expect(response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(response.headers.get('Content-Length')).toBe('3')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox")
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
  })

  it('fails the download when storage breaks in the middle of the stream', async () => {
    send.mockResolvedValue({
      Body: s3BodyFailingMidStream([1, 2]),
      ContentType: 'image/jpeg',
      ContentLength: 3,
    })

    const response = await handler(request, { params: Promise.resolve({ key: allowed }) })

    expect(response.headers.get('Content-Length')).toBe('3')
    await expect(response.arrayBuffer()).rejects.toThrow('S3 connection reset')
  })
})

it('rejects private keys before accessing local profile storage', async () => {
  useLocal.mockReturnValue(true)
  const response = await profileMedia(request, {
    params: Promise.resolve({ key: ['maintenance', 'tenant-1', 'private.jpg'] }),
  })
  expect(response.status).toBe(404)
  expect(readLocalUpload).not.toHaveBeenCalled()
})
