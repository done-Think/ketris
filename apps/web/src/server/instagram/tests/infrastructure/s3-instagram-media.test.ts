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
  it.each([
    {
      width: 120,
      height: 80,
      aspectRatio: 1.5,
      left: 0,
      top: 0,
      cropWidth: 120,
      cropHeight: 80,
      zoom: 1,
      x: 0.5,
      y: 0.5,
      outputHeight: 720,
      orientation: 1,
    },
    {
      width: 120,
      height: 90,
      aspectRatio: 4 / 3,
      left: 0,
      top: 0,
      cropWidth: 120,
      cropHeight: 90,
      zoom: 1,
      x: 0.5,
      y: 0.5,
      outputHeight: 810,
      orientation: 1,
    },
    {
      width: 160,
      height: 90,
      aspectRatio: 1080 / 608,
      left: 0,
      top: 0,
      cropWidth: 160,
      cropHeight: 90,
      zoom: 1,
      x: 0.5,
      y: 0.5,
      outputHeight: 608,
      orientation: 1,
    },
    {
      width: 80,
      height: 120,
      aspectRatio: 0.8,
      left: 0,
      top: 10,
      cropWidth: 80,
      cropHeight: 100,
      zoom: 1,
      x: 0.5,
      y: 0.5,
      outputHeight: 1350,
      orientation: 1,
    },
    {
      width: 120,
      height: 80,
      aspectRatio: 1.5,
      left: 60,
      top: 40,
      cropWidth: 60,
      cropHeight: 40,
      zoom: 2,
      x: 1,
      y: 1,
      outputHeight: 720,
      orientation: 1,
    },
    {
      width: 120,
      height: 80,
      aspectRatio: 0.8,
      left: 10,
      top: 0,
      cropWidth: 100,
      cropHeight: 80,
      zoom: 1,
      x: 0.5,
      y: 0.5,
      outputHeight: 1350,
      orientation: 6,
    },
  ])(
    'prepares ratio $aspectRatio with no padding, including EXIF $orientation',
    async ({
      width,
      height,
      aspectRatio,
      left,
      top,
      cropWidth,
      cropHeight,
      zoom,
      x,
      y,
      outputHeight,
      orientation,
    }) => {
      const patch = await sharp({
        create: {
          width: cropWidth,
          height: cropHeight,
          channels: 3,
          background: { r: 0, g: 100, b: 0 },
        },
      })
        .png()
        .toBuffer()
      const original = await sharp({
        create: { width, height, channels: 3, background: { r: 200, g: 0, b: 0 } },
      })
        .composite([{ input: patch, left, top }])
        .withMetadata({ orientation })
        .png()
        .toBuffer()
      send
        .mockResolvedValueOnce({
          ContentLength: original.length,
          Body: { transformToByteArray: async () => original },
        })
        .mockResolvedValueOnce({})
      const url = '/api/properties/media/properties/tenant-a/photo.png'
      await new S3InstagramMedia().prepare(
        'tenant-a',
        'job',
        [url],
        [{ url, x, y, zoom, aspectRatio }],
      )
      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[1][0]).toBeInstanceOf(PutObjectCommand)
      expect(send.mock.calls[1][0].input.Key).toBe('properties/tenant-a/instagram/job/0.jpg')
      const output = send.mock.calls[1][0].input.Body
      expect(await sharp(output).metadata()).toMatchObject({
        width: 1080,
        height: outputHeight,
        format: 'jpeg',
      })
      const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true })
      for (const [px, py] of [
        [10, 10],
        [1069, 10],
        [540, Math.floor(outputHeight / 2)],
        [10, outputHeight - 11],
        [1069, outputHeight - 11],
      ]) {
        const offset = (py * info.width + px) * info.channels
        expect(data[offset]).toBeLessThan(15)
        expect(data[offset + 1]).toBeGreaterThan(85)
        expect(data[offset + 2]).toBeLessThan(15)
      }
    },
  )

  it('uses one landscape output size for mixed carousel photos', async () => {
    const urls = [
      '/api/properties/media/properties/tenant-a/landscape.png',
      '/api/properties/media/properties/tenant-a/portrait.png',
    ]
    for (const [width, height] of [
      [120, 80],
      [80, 120],
    ]) {
      const original = await sharp({
        create: { width, height, channels: 3, background: { r: 0, g: 100, b: 0 } },
      })
        .png()
        .toBuffer()
      send
        .mockResolvedValueOnce({
          ContentLength: original.length,
          Body: { transformToByteArray: async () => original },
        })
        .mockResolvedValueOnce({})
    }
    await new S3InstagramMedia().prepare(
      'tenant-a',
      'job',
      urls,
      urls.map((url) => ({ url, x: 0.5, y: 0.5, zoom: 1, aspectRatio: 1.5 })),
    )
    const writes = send.mock.calls
      .map(([command]) => command)
      .filter((command) => command instanceof PutObjectCommand)
    expect(send).toHaveBeenCalledTimes(4)
    expect(writes).toHaveLength(2)
    for (const command of writes) {
      const output = command.input.Body
      if (!Buffer.isBuffer(output)) throw new Error('Expected the derived JPEG as a Buffer')
      expect(await sharp(output).metadata()).toMatchObject({ width: 1080, height: 720 })
    }
  })

  it('rejects inconsistent carousel ratios before accessing storage', async () => {
    const urls = ['/first', '/second']
    await expect(
      new S3InstagramMedia().prepare(
        'tenant-a',
        'job',
        urls,
        urls.map((url, index) => ({
          url,
          x: 0.5,
          y: 0.5,
          zoom: 1,
          aspectRatio: index ? 0.8 : 1.5,
        })),
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_INVALID_MEDIA' })
    expect(send).not.toHaveBeenCalled()
  })
  it.each([
    {
      name: 'left',
      width: 120,
      height: 60,
      x: 0,
      y: 0.5,
      zoom: 1,
      left: 0,
      top: 0,
      side: 60,
      orientation: 1,
    },
    {
      name: 'right',
      width: 120,
      height: 60,
      x: 1,
      y: 0.5,
      zoom: 1,
      left: 60,
      top: 0,
      side: 60,
      orientation: 1,
    },
    {
      name: 'bottom',
      width: 60,
      height: 120,
      x: 0.5,
      y: 1,
      zoom: 1,
      left: 0,
      top: 60,
      side: 60,
      orientation: 1,
    },
    {
      name: 'zoomed square',
      width: 60,
      height: 60,
      x: 1,
      y: 1,
      zoom: 2,
      left: 30,
      top: 30,
      side: 30,
      orientation: 1,
    },
    {
      name: 'EXIF rotated bottom',
      width: 120,
      height: 60,
      x: 0.5,
      y: 1,
      zoom: 1,
      left: 60,
      top: 0,
      side: 60,
      orientation: 6,
    },
  ])(
    'publishes the user-selected $name region and writes only the derived object',
    async ({ width, height, x, y, zoom, left, top, side, orientation }) => {
      const patch = await sharp({
        create: { width: side, height: side, channels: 3, background: { r: 0, g: 100, b: 0 } },
      })
        .png()
        .toBuffer()
      const original = await sharp({
        create: { width, height, channels: 3, background: { r: 200, g: 0, b: 0 } },
      })
        .composite([{ input: patch, left, top }])
        .withMetadata({ orientation })
        .png()
        .toBuffer()
      send
        .mockResolvedValueOnce({
          ContentLength: original.length,
          Body: { transformToByteArray: async () => original },
        })
        .mockResolvedValueOnce({})
      const url = '/api/properties/media/properties/tenant-a/photo.png'
      await new S3InstagramMedia().prepare('tenant-a', 'job', [url], [{ url, x, y, zoom }])
      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[1][0]).toBeInstanceOf(PutObjectCommand)
      expect(send.mock.calls[1][0].input.Key).toBe('properties/tenant-a/instagram/job/0.jpg')
      const { data, info } = await sharp(send.mock.calls[1][0].input.Body)
        .raw()
        .toBuffer({ resolveWithObject: true })
      expect(info).toMatchObject({ width: 1080, height: 1080 })
      for (const [px, py] of [
        [10, 10],
        [1069, 10],
        [540, 540],
        [10, 1069],
        [1069, 1069],
      ]) {
        const offset = (py * info.width + px) * info.channels
        expect(data[offset]).toBeLessThan(15)
        expect(data[offset + 1]).toBeGreaterThan(85)
        expect(data[offset + 2]).toBeLessThan(15)
      }
    },
  )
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
