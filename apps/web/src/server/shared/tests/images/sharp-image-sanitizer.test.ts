// @vitest-environment node
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { handleRouteError } from '@server/shared/http/handle-route-error'
import { isImageDecodeError } from '@server/shared/images/image-processing-error'
import { SharpImageSanitizer } from '@server/shared/images/sharp-image-sanitizer'

import {
  createAnimatedWebp,
  createPhotoWithGps,
  createSidewaysPhoto,
  createTestImage,
  createTransparentPng,
  disguisedFiles,
  gpsIfdPointerTags,
} from '../fixtures/uploaded-image-files'

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException }))

const sanitizer = new SharpImageSanitizer()

function sanitize(body: Uint8Array, filename = 'photo') {
  return sanitizer.sanitize({ filename, body })
}

describe('SharpImageSanitizer', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['jpeg', 'casa.jpeg', 'image/jpeg', 'casa.jpeg', 'jpeg'],
    ['png', 'logo.png', 'image/webp', 'logo.webp', 'webp'],
    ['webp', 'banner.webp', 'image/webp', 'banner.webp', 'webp'],
  ] as const)(
    're-encodes a real %s image as %s',
    async (format, filename, contentType, storedName, storedFormat) => {
      const image = await sanitize(await createTestImage(format, 80, 60), filename)

      expect(image).toMatchObject({ filename: storedName, contentType })
      await expect(sharp(image!.body).metadata()).resolves.toMatchObject({
        format: storedFormat,
        width: 80,
        height: 60,
      })
    },
  )

  it('removes EXIF, including the GPS location, from the stored photo', async () => {
    const photo = await createPhotoWithGps()
    const original = await sharp(photo).metadata()
    expect(gpsIfdPointerTags.some((tag) => original.exif?.includes(tag))).toBe(true)

    const image = await sanitize(photo)
    const stored = await sharp(image!.body).metadata()

    expect(stored.exif).toBeUndefined()
    expect(image!.body.includes(Buffer.from('Test Camera'))).toBe(false)
  })

  it('applies the EXIF orientation before removing it, so the photo stays upright', async () => {
    const image = await sanitize(await createSidewaysPhoto())
    const stored = await sharp(image!.body).metadata()

    expect(stored).toMatchObject({ width: 40, height: 80 })
    expect(stored.orientation).toBeUndefined()
  })

  it('keeps the transparency of a PNG converted to WebP', async () => {
    const image = await sanitize(await createTransparentPng(), 'logo.png')

    await expect(sharp(image!.body).metadata()).resolves.toMatchObject({
      format: 'webp',
      hasAlpha: true,
    })
  })

  it.each(Object.entries(disguisedFiles))('rejects %s content', async (_name, body) => {
    await expect(sanitize(body)).resolves.toBeNull()
  })

  it.each(['gif', 'tiff', 'avif'] as const)(
    'rejects a real %s image outside the allowed formats',
    async (format) => {
      await expect(sanitize(await createTestImage(format))).resolves.toBeNull()
    },
  )

  it('rejects empty and random bytes', async () => {
    await expect(sanitize(new Uint8Array())).resolves.toBeNull()
    await expect(sanitize(new Uint8Array(256).fill(7))).resolves.toBeNull()
  })

  it.each(['jpeg', 'png', 'webp'] as const)('rejects a truncated %s image', async (format) => {
    const image = await createTestImage(format, 400, 300)

    await expect(sanitize(image.subarray(0, image.length - 40))).resolves.toBeNull()
  })

  it('rejects a webp whose header is intact but whose pixels are corrupted', async () => {
    const image = await sharp({
      create: { width: 64, height: 48, channels: 3, background: '#286edc' },
    })
      .webp({ lossless: true })
      .toBuffer()
    const corrupted = Buffer.from(image).fill(0, 25)

    await expect(sharp(corrupted).metadata()).resolves.toMatchObject({ format: 'webp' })
    await expect(sanitize(corrupted)).resolves.toBeNull()
  })

  it.each([
    'webp2vips: unable to read pixels',
    'jpeg2vips: out of order read',
    'png2vips: bad chunk',
  ])('treats the libvips pixel read failure "%s" as an invalid image', (message) => {
    expect(isImageDecodeError(new Error(message))).toBe(true)
  })

  it('rejects an animated image', async () => {
    await expect(sanitize(await createAnimatedWebp())).resolves.toBeNull()
  })

  it('rejects an image above the pixel limit', async () => {
    const limited = new SharpImageSanitizer({ maxPixels: 100 })
    const body = (size: number) => createTestImage('png', size, size)

    await expect(limited.sanitize({ filename: 'a.png', body: await body(20) })).resolves.toBeNull()
    await expect(
      limited.sanitize({ filename: 'a.png', body: await body(10) }),
    ).resolves.toMatchObject({ contentType: 'image/webp' })
  })

  it('reports a sharp failure that is not about the image as a 503 with its cause', async () => {
    const outOfMemory = new Error('vips_malloc: out of memory --- size == 64MB')
    vi.spyOn(sharp.prototype, 'metadata').mockRejectedValueOnce(outOfMemory)

    const failure = sanitize(await createTestImage('png'), 'logo.png')

    await expect(failure).rejects.toMatchObject({
      status: 503,
      code: 'IMAGE_PROCESSING_UNAVAILABLE',
      cause: outOfMemory,
    })
  })

  it('sends the 503 to Sentry with only the name of the sharp failure', async () => {
    vi.spyOn(sharp.prototype, 'metadata').mockRejectedValueOnce(
      new Error('vips_malloc: out of memory --- size == 64MB'),
    )
    const error = await sanitize(await createTestImage('png'), 'logo.png').catch(
      (caught: unknown) => caught,
    )

    const response = handleRouteError(error)

    expect(response.status).toBe(503)
    expect(captureException).toHaveBeenCalledTimes(1)
    const reported = captureException.mock.calls[0][0]
    expect(reported).toMatchObject({ code: 'IMAGE_PROCESSING_UNAVAILABLE' })
    expect(reported.cause).toMatchObject({ name: 'Error', message: 'none' })
    expect(JSON.stringify(reported.cause)).not.toContain('vips_malloc')
  })
})
