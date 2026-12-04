// @vitest-environment node
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { NextRequest } from 'next/server'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createPhotoWithGps,
  createTestImage,
  createTransparentPng,
  disguisedFiles,
} from '@server/shared/tests/fixtures/uploaded-image-files'
import { createMultipartRequest } from '@server/shared/tests/fixtures/multipart-request'

const { send, captureException } = vi.hoisted(() => ({ send: vi.fn(), captureException: vi.fn() }))
vi.mock('@server/db/prisma', () => ({ prisma: {} }))
vi.mock('@server/auth/container', () => ({ authContainer: { tokenService: {} } }))
vi.mock('@server/auth/require-bearer-auth', () => ({
  requireBearerAuth: async () => ({ sub: 'owner-1', tenantId: 'tenant-1', role: 'OWNER' }),
}))
vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@server/shared/storage/s3-client', async () => ({
  ...(await vi.importActual<typeof import('@server/shared/storage/s3-client')>(
    '@server/shared/storage/s3-client',
  )),
  getS3Client: () => ({ send }),
}))

let directory: string
let jpeg: Buffer
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'ketris-property-upload-'))
  jpeg = await createTestImage('jpeg')
})
afterAll(async () => {
  await rm(directory, { recursive: true, force: true })
})
beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('AWS_REGION', 'us-east-1')
  vi.stubEnv('S3_BUCKET_NAME', 'unit-private-bucket')
  for (const name of [
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_PROFILE',
    'AWS_WEB_IDENTITY_TOKEN_FILE',
    'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI',
    'AWS_CONTAINER_CREDENTIALS_FULL_URI',
  ])
    vi.stubEnv(name, '')
  send.mockRejectedValue(
    Object.assign(new Error('Could not load credentials from any providers'), {
      name: 'CredentialsProviderError',
    }),
  )
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

async function routes() {
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(directory)
  try {
    const { POST } = await import('@/app/api/properties/media/route')
    const { GET } = await import('@/app/api/properties/media/[...key]/route')
    return { POST, GET }
  } finally {
    cwd.mockRestore()
  }
}
function uploadRequest(body: Uint8Array = jpeg, name = 'fachada.JPG', type = 'image/jpeg') {
  const form = new FormData()
  form.set('file', new File([new Uint8Array(body)], name, { type }))
  return createMultipartRequest('http://localhost/api/properties/media', form)
}

describe('property media storage through the actual composition and HTTP handlers', () => {
  it('uploads a JPG with GPS and serves it locally without EXIF and without AWS credentials', async () => {
    const photo = await createPhotoWithGps()
    expect((await sharp(photo).metadata()).exif).toBeDefined()
    const { POST, GET } = await routes()
    const response = await POST(await uploadRequest(photo))
    expect(response.status).toBe(201)
    const { media } = await response.json()
    expect(media).toMatchObject({
      url: expect.stringMatching(
        /^\/api\/properties\/media\/properties\/tenant-1\/.+-fachada.JPG$/,
      ),
      contentType: 'image/jpeg',
    })
    const key = media.url.slice('/api/properties/media/'.length)
    const stored = await readFile(path.join(directory, '.local/uploads/properties', key))
    expect(await sharp(stored).metadata()).toMatchObject({ format: 'jpeg', width: 64, height: 48 })
    expect((await sharp(stored).metadata()).exif).toBeUndefined()
    const image = await GET(new NextRequest('http://localhost' + media.url), {
      params: Promise.resolve({ key: key.split('/') }),
    })
    expect(image.status).toBe(200)
    expect(image.headers.get('Content-Type')).toBe('image/jpeg')
    expect(image.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(image.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox")
    expect(Buffer.from(await image.arrayBuffer())).toEqual(stored)
    expect(send).not.toHaveBeenCalled()
  }, 20000)
  it('stores a PNG as WebP and serves it with the WebP type', async () => {
    const { POST, GET } = await routes()
    const response = await POST(
      await uploadRequest(await createTransparentPng(), 'logo.png', 'image/png'),
    )
    expect(response.status).toBe(201)
    const { media } = await response.json()
    expect(media).toMatchObject({
      url: expect.stringMatching(/^\/api\/properties\/media\/properties\/tenant-1\/.+-logo\.webp$/),
      contentType: 'image/webp',
    })
    const key = media.url.slice('/api/properties/media/'.length)
    const image = await GET(new NextRequest('http://localhost' + media.url), {
      params: Promise.resolve({ key: key.split('/') }),
    })
    expect(image.headers.get('Content-Type')).toBe('image/webp')
    expect(await sharp(Buffer.from(await image.arrayBuffer())).metadata()).toMatchObject({
      format: 'webp',
      hasAlpha: true,
    })
  }, 20000)
  it.each(Object.entries(disguisedFiles))(
    'rejects %s disguised as a JPEG photo without writing it',
    async (_name, body) => {
      const { POST } = await routes()
      const response = await POST(await uploadRequest(body, 'disguised.jpg'))
      expect(response.status).toBe(400)
      expect((await response.json()).error.code).toBe('PROPERTY_MEDIA_VALIDATION_ERROR')
      const stored = await readdir(
        path.join(directory, '.local/uploads/properties/properties/tenant-1'),
      ).catch(() => [])
      expect(stored.filter((name) => name.includes('disguised'))).toEqual([])
      expect(send).not.toHaveBeenCalled()
    },
  )
  it('refuses a body declared above 8 MiB with 413 before reading or writing it', async () => {
    const { POST } = await routes()
    const request = await uploadRequest(jpeg, 'too-large.jpg')
    request.headers.set('content-length', String(12 * 1024 * 1024))
    const formData = vi.spyOn(request, 'formData')
    const response = await POST(request)
    expect(response.status).toBe(413)
    expect((await response.json()).error).toMatchObject({
      code: 'UPLOAD_TOO_LARGE',
      message: 'Imagem muito grande. O limite é 8MB.',
    })
    expect(formData).not.toHaveBeenCalled()
    const stored = await readdir(
      path.join(directory, '.local/uploads/properties/properties/tenant-1'),
    ).catch(() => [])
    expect(stored.filter((name) => name.includes('too-large'))).toEqual([])
  })
  it('refuses a body without Content-Length with 411 before reading it', async () => {
    const { POST } = await routes()
    const form = new FormData()
    form.set('file', new File([new Uint8Array(jpeg)], 'chunked.jpg', { type: 'image/jpeg' }))
    const response = await POST(
      new NextRequest('http://localhost/api/properties/media', { method: 'POST', body: form }),
    )
    expect(response.status).toBe(411)
    expect((await response.json()).error.code).toBe('UPLOAD_LENGTH_REQUIRED')
  })
  it('returns 404 for a missing local image without contacting S3', async () => {
    const { GET } = await routes()
    const response = await GET(
      new NextRequest('http://localhost/api/properties/media/properties/tenant-1/missing.jpg'),
      { params: Promise.resolve({ key: ['properties', 'tenant-1', 'missing.jpg'] }) },
    )
    expect(response.status).toBe(404)
    expect(send).not.toHaveBeenCalled()
  })
  it.each(['production', 'development'])(
    'returns a specific 503 for cloud failure in %s without silently switching storage',
    async (mode) => {
      vi.stubEnv('NODE_ENV', mode)
      if (mode === 'development') vi.stubEnv('AWS_PROFILE', 'unit-expired-profile')
      const { POST } = await routes()
      const response = await POST(await uploadRequest())
      expect(response.status).toBe(503)
      const body = await response.json()
      expect(body.error).toMatchObject({
        code: 'PROPERTY_MEDIA_STORAGE_UNAVAILABLE',
        message: expect.stringContaining('serviço de imagens'),
      })
      expect(JSON.stringify(body)).not.toMatch(
        /CredentialsProviderError|Could not load credentials|stack/,
      )
      expect(captureException).toHaveBeenCalled()
    },
  )
  it('preserves successful uploads when S3 is configured', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    send.mockResolvedValue({})
    const { POST } = await routes()
    const response = await POST(await uploadRequest())
    expect(response.status).toBe(201)
    expect(send.mock.calls[0][0].input).toMatchObject({
      Bucket: 'unit-private-bucket',
      ContentType: 'image/jpeg',
      Body: expect.any(Buffer),
    })
    expect(send.mock.calls[0][0].input.Body).not.toEqual(jpeg)
    expect(await sharp(send.mock.calls[0][0].input.Body).metadata()).toMatchObject({
      format: 'jpeg',
    })
    expect((await response.json()).media.url).toMatch(
      /^\/api\/properties\/media\/properties\/tenant-1\//,
    )
  })
  it('maps cloud image-read failures to the same public 503 contract', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const { GET } = await routes()
    const response = await GET(
      new NextRequest('http://localhost/api/properties/media/properties/tenant-1/photo.jpg'),
      { params: Promise.resolve({ key: ['properties', 'tenant-1', 'photo.jpg'] }) },
    )
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('PROPERTY_MEDIA_STORAGE_UNAVAILABLE')
    expect(captureException).toHaveBeenCalledTimes(1)
    expect(captureException.mock.calls[0][0]).toMatchObject({
      code: 'PROPERTY_MEDIA_STORAGE_UNAVAILABLE',
      cause: expect.any(Error),
    })
  })
})
