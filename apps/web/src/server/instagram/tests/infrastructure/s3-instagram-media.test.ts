import sharp from 'sharp'
import { DeleteObjectsCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { S3InstagramMedia } from '../../infrastructure/s3-instagram-media'
import { configureInstagramTestEnv } from '../fixtures/environment'
import { versionedBucket } from '../fixtures/versioned-bucket'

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

const preparedKey = (index: number) =>
  new RegExp(`^instagram/tenant-a/job/[0-9a-f-]{36}/${index}\\.jpg$`)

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
      expect(send.mock.calls[1][0].input.Key).toMatch(preparedKey(0))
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
      expect(send.mock.calls[1][0].input.Key).toMatch(preparedKey(0))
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
      expect(keys).toEqual([expect.stringMatching(preparedKey(0))])
      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand)
      expect(send.mock.calls[0][0].input.Key).toBe('properties/tenant-a/photo.png')
      const writes = send.mock.calls
        .map(([command]) => command)
        .filter((command) => command instanceof PutObjectCommand)
      expect(writes).toHaveLength(1)
      const uploaded = writes[0].input
      expect(uploaded.Key).toMatch(preparedKey(0))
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
  it.each([
    '/api/properties/media/properties/tenant-a/%2e%2e',
    '/api/properties/media/properties/tenant-a/nested/photo.png',
    '/api/properties/media/properties/tenant-a/instagram/job/0.jpg',
    '/api/properties/media/properties/tenant-a/%E0%A4%A',
    '/api/instagram/media/job/0',
  ])('rejects %s without reading any object', async (url) => {
    await expect(new S3InstagramMedia().prepare('tenant-a', 'job', [url])).rejects.toMatchObject({
      code: 'INSTAGRAM_UNSUPPORTED_MEDIA',
    })
    expect(send).not.toHaveBeenCalled()
  })
})

describe('Erasing Instagram copies from the versioned bucket', () => {
  it('erases every version and delete marker under a job folder, across listing pages', async () => {
    const bucket = versionedBucket(
      send,
      [
        { Key: 'instagram/tenant-a/job/0.jpg', VersionId: 'a' },
        { Key: 'instagram/tenant-a/job/0.jpg', VersionId: 'b' },
        { Key: 'instagram/tenant-a/job/0.jpg', VersionId: 'c', marker: true },
        { Key: 'instagram/tenant-a/job/1.jpg', VersionId: 'null' },
        { Key: 'instagram/tenant-a/other-job/0.jpg', VersionId: 'd' },
        { Key: 'properties/tenant-a/photo.jpg', VersionId: 'e' },
      ],
      2,
    )
    await new S3InstagramMedia().removePrefix('instagram/tenant-a/job/')
    expect(bucket.map(({ Key, VersionId }) => `${Key}@${VersionId}`)).toEqual([
      'instagram/tenant-a/other-job/0.jpg@d',
      'properties/tenant-a/photo.jpg@e',
    ])
    const deletions = send.mock.calls.flatMap(([command]) =>
      command instanceof DeleteObjectsCommand ? (command.input.Delete?.Objects ?? []) : [],
    )
    expect(deletions.every((object) => object.VersionId)).toBe(true)
  })
  it('erases every version of the recorded keys and keeps the other copies of the job', async () => {
    const bucket = versionedBucket(send, [
      { Key: 'properties/tenant-a/instagram/job/0.jpg', VersionId: 'a' },
      { Key: 'properties/tenant-a/instagram/job/0.jpg', VersionId: 'b' },
      { Key: 'properties/tenant-a/instagram/job/0.jpg.tmp', VersionId: 'c' },
      { Key: 'instagram/tenant-a/job/1.jpg', VersionId: 'd' },
    ])
    await new S3InstagramMedia().remove([
      'properties/tenant-a/instagram/job/0.jpg',
      'instagram/tenant-a/job/1.jpg',
    ])
    expect(bucket.map(({ Key }) => Key)).toEqual(['properties/tenant-a/instagram/job/0.jpg.tmp'])
  })
  it('fails when a version is still listed after the deletion', async () => {
    versionedBucket(send, [{ Key: 'instagram/tenant-a/job/0.jpg', VersionId: 'a' }])
    const listing = send.getMockImplementation()
    send.mockImplementation(async (command) =>
      command instanceof DeleteObjectsCommand ? {} : listing?.(command),
    )
    await expect(
      new S3InstagramMedia().removePrefix('instagram/tenant-a/job/'),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_MEDIA_DELETION_FAILED' })
  })
  it('fails a deletion with per-object errors instead of claiming success', async () => {
    send
      .mockResolvedValueOnce({
        IsTruncated: false,
        Versions: [{ Key: 'instagram/tenant-a/job/0.jpg', VersionId: 'a' }],
      })
      .mockResolvedValueOnce({ Errors: [{ Code: 'AccessDenied' }] })
    await expect(
      new S3InstagramMedia().remove(['instagram/tenant-a/job/0.jpg']),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_MEDIA_DELETION_FAILED' })
  })
  it.each(['', 'properties/tenant-a/', 'properties/tenant-a/photo.jpg', 'instagram/tenant-a/'])(
    'refuses to erase %j outside an Instagram job folder',
    async (target) => {
      const media = new S3InstagramMedia()
      await expect(media.removePrefix(target)).rejects.toMatchObject({
        code: 'INSTAGRAM_MEDIA_DELETION_FAILED',
      })
      await expect(media.remove([target])).rejects.toMatchObject({
        code: 'INSTAGRAM_MEDIA_DELETION_FAILED',
      })
      expect(send).not.toHaveBeenCalled()
    },
  )
  it('refuses a deletion step once its budget is spent, without calling storage', async () => {
    await expect(
      new S3InstagramMedia().removePrefix('instagram/tenant-a/job/', Date.now() - 1),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_STORAGE_DEADLINE_EXCEEDED' })
    expect(send).not.toHaveBeenCalled()
  })
  it('gives every listing page and deletion batch its own cancellable deadline', async () => {
    versionedBucket(
      send,
      Array.from({ length: 3 }, (_, index) => ({
        Key: `instagram/tenant-a/job/${index}.jpg`,
        VersionId: `v${index}`,
      })),
      1,
    )
    await new S3InstagramMedia().removePrefix('instagram/tenant-a/job/', Date.now() + 60_000)
    expect(send.mock.calls.length).toBeGreaterThan(3)
    for (const [, options] of send.mock.calls)
      expect(options?.abortSignal).toBeInstanceOf(AbortSignal)
  })
})

describe('Instagram photo preparation under the worker lease', () => {
  const sources = [
    '/api/properties/media/properties/tenant-a/one.png',
    '/api/properties/media/properties/tenant-a/two.png',
  ]
  async function photoBucket(extra: { Key: string; VersionId: string }[] = []) {
    const original = await sharp({
      create: { width: 60, height: 60, channels: 3, background: { r: 0, g: 100, b: 0 } },
    })
      .png()
      .toBuffer()
    return versionedBucket(send, [
      { Key: 'properties/tenant-a/one.png', VersionId: 'a', Body: original },
      { Key: 'properties/tenant-a/two.png', VersionId: 'b', Body: original },
      ...extra,
    ])
  }

  it('erases only its own run folder when the lease is lost, keeping the new worker copies', async () => {
    const newerRun = 'instagram/tenant-a/job/11111111-1111-4111-8111-111111111111/0.jpg'
    const bucket = await photoBucket([{ Key: newerRun, VersionId: 'newer' }])
    const holdsLease = vi.fn<() => Promise<boolean>>()
    holdsLease.mockResolvedValueOnce(true).mockResolvedValueOnce(false)

    await expect(
      new S3InstagramMedia().prepare('tenant-a', 'job', sources, [], holdsLease),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_LEASE_LOST' })

    expect(holdsLease).toHaveBeenCalledTimes(2)
    expect(bucket.map(({ Key }) => Key)).toEqual([
      'properties/tenant-a/one.png',
      'properties/tenant-a/two.png',
      newerRun,
    ])
    const purged = send.mock.calls
      .map(([command]) => command)
      .filter((command) => command instanceof DeleteObjectsCommand)
      .flatMap((command) => command.input.Delete?.Objects ?? [])
    expect(purged).toHaveLength(1)
    expect(purged[0].Key).toMatch(preparedKey(0))
  })
  it('does not write a photo once the lease was lost before the upload', async () => {
    await photoBucket()
    const holdsLease = vi.fn<() => Promise<boolean>>().mockResolvedValue(false)

    await expect(
      new S3InstagramMedia().prepare('tenant-a', 'job', sources, [], holdsLease),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_LEASE_LOST' })

    const commands = send.mock.calls.map(([command]) => command)
    expect(commands.some((command) => command instanceof PutObjectCommand)).toBe(false)
    expect(commands.some((command) => command instanceof DeleteObjectsCommand)).toBe(false)
  })
  it('erases its own run folder when a later photo fails', async () => {
    const bucket = await photoBucket()
    bucket.splice(1, 1)

    await expect(new S3InstagramMedia().prepare('tenant-a', 'job', sources)).rejects.toThrow(
      'NoSuchKey',
    )

    expect(bucket.map(({ Key }) => Key)).toEqual(['properties/tenant-a/one.png'])
  })
  it('gives every read and write its own cancellable deadline', async () => {
    await photoBucket()
    await new S3InstagramMedia().prepare('tenant-a', 'job', sources)
    expect(send).toHaveBeenCalledTimes(4)
    for (const [, options] of send.mock.calls)
      expect(options?.abortSignal).toBeInstanceOf(AbortSignal)
  })
})
