import sharp from 'sharp'
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { S3InstagramMedia } from '../../infrastructure/s3-instagram-media'
import { configureInstagramTestEnv } from '../fixtures/environment'

const send = vi.hoisted(() => vi.fn())
vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => ({ send }),
  getUploadsBucketName: () => 'test-bucket',
}))
beforeEach(() => {
  configureInstagramTestEnv()
  send.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('Tenant-scoped Instagram photos', () => {
  it('rejects external hosts and another tenant prefix without reading any object', async () => {
    const media = new S3InstagramMedia()
    await expect(
      media.prepare('tenant-a', 'job', ['https://attacker.example/photo.jpg']),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_UNSUPPORTED_MEDIA' })
    await expect(
      media.prepare('tenant-a', 'job', ['/api/properties/media/properties/tenant-b/photo.jpg']),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_UNSUPPORTED_MEDIA' })
    expect(send).not.toHaveBeenCalled()
  })
  it.each([
    { orientation: 'landscape', width: 120, height: 60 },
    { orientation: 'portrait', width: 60, height: 120 },
    { orientation: 'square', width: 60, height: 60 },
  ])(
    'publishes the center of a $orientation photo without padding or modifying the original',
    async ({ width, height }) => {
      const side = Math.min(width, height)
      const centerWidth = Math.min(width, side + 20)
      const centerHeight = Math.min(height, side + 20)
      const center = await sharp({
        create: {
          width: centerWidth,
          height: centerHeight,
          channels: 3,
          background: { r: 0, g: 100, b: 0 },
        },
      })
        .png()
        .toBuffer()
      const original = await sharp({
        create: { width, height, channels: 3, background: { r: 200, g: 0, b: 0 } },
      })
        .composite([
          { input: center, left: (width - centerWidth) / 2, top: (height - centerHeight) / 2 },
        ])
        .png()
        .toBuffer()
      send
        .mockResolvedValueOnce({
          ContentLength: original.length,
          Body: { transformToByteArray: async () => original },
        })
        .mockResolvedValueOnce({})
      const keys = await new S3InstagramMedia().prepare('tenant-a', 'job', [
        '/api/properties/media/properties/tenant-a/photo.png',
      ])
      expect(keys).toEqual(['properties/tenant-a/instagram/job/0.jpg'])
      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand)
      expect(send.mock.calls[0][0].input.Key).toBe('properties/tenant-a/photo.png')
      const writes = send.mock.calls
        .map(([command]) => command)
        .filter((command) => command instanceof PutObjectCommand)
      expect(writes).toHaveLength(1)
      const uploaded = writes[0].input
      expect(uploaded.Key).toBe('properties/tenant-a/instagram/job/0.jpg')
      expect(uploaded.ContentType).toBe('image/jpeg')
      const output = uploaded.Body
      if (!Buffer.isBuffer(output)) throw new Error('Expected the derived JPEG as a Buffer')
      expect(await sharp(output).metadata()).toMatchObject({
        width: 1080,
        height: 1080,
        format: 'jpeg',
      })
      const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true })
      for (const [x, y] of [
        [0, 0],
        [1079, 0],
        [540, 540],
        [0, 1079],
        [1079, 1079],
      ]) {
        const offset = (y * info.width + x) * info.channels
        expect(data[offset]).toBeLessThan(10)
        expect(data[offset + 1]).toBeGreaterThan(90)
        expect(data[offset + 1]).toBeLessThan(110)
        expect(data[offset + 2]).toBeLessThan(10)
      }
      expect(await sharp(original).metadata()).toMatchObject({ width, height, format: 'png' })
    },
  )
  it('fails a deletion with per-object errors instead of claiming success', async () => {
    send.mockResolvedValueOnce({ Errors: [{ Code: 'AccessDenied' }] })
    await expect(new S3InstagramMedia().remove(['derived.jpg'])).rejects.toMatchObject({
      code: 'INSTAGRAM_MEDIA_DELETION_FAILED',
    })
  })
})
