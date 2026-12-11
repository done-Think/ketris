import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { streamingOnlyS3Body } from '@server/shared/tests/fixtures/streaming-only-s3-body'
import { GET } from '../media/[...key]/route'

const send = vi.hoisted(() => vi.fn())
vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => ({ send }),
  getUploadsBucketName: () => 'test-bucket',
  shouldUseLocalUploadsStorage: () => false,
}))
beforeEach(() => send.mockReset())

describe('Public property media and Instagram derivatives', () => {
  it('does not let the legacy public proxy bypass an Instagram photo signature', async () => {
    const response = await GET(
      new NextRequest(
        'https://ketris.example/api/properties/media/properties/tenant-a/instagram/job/0.jpg',
      ),
      { params: Promise.resolve({ key: ['properties', 'tenant-a', 'instagram', 'job', '0.jpg'] }) },
    )
    expect(response.status).toBe(404)
    expect(send).not.toHaveBeenCalled()
  })
  it('does not serve Instagram copies stored under their own prefix', async () => {
    const response = await GET(
      new NextRequest('https://ketris.example/api/properties/media/instagram/tenant-a/job/0.jpg'),
      { params: Promise.resolve({ key: ['instagram', 'tenant-a', 'job', '0.jpg'] }) },
    )
    expect(response.status).toBe(404)
    expect(send).not.toHaveBeenCalled()
  })
  it('preserves access to original property photos', async () => {
    send.mockResolvedValue({
      ContentType: 'image/jpeg',
      Body: streamingOnlyS3Body([1, 2, 3]),
    })
    const response = await GET(
      new NextRequest(
        'https://ketris.example/api/properties/media/properties/tenant-a/original.jpg',
      ),
      { params: Promise.resolve({ key: ['properties', 'tenant-a', 'original.jpg'] }) },
    )
    expect(response.status).toBe(200)
    expect(send.mock.calls[0][0].input.Key).toBe('properties/tenant-a/original.jpg')
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
  })
})
