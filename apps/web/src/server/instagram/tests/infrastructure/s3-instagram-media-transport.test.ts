// @vitest-environment node
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { S3Client } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { S3InstagramMedia } from '../../infrastructure/s3-instagram-media'
import { configureInstagramTestEnv } from '../fixtures/environment'

const storage = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => storage.client,
  getUploadsBucketName: () => 'test-bucket',
}))

type Handler = (request: IncomingMessage, response: ServerResponse) => void
type Received = { method: string; url: string; closed: Promise<void> }

const received: Received[] = []
let handler: Handler = () => undefined
const server = createServer((request, response) => {
  const closed = new Promise<void>((resolve) => response.on('close', resolve))
  received.push({ method: request.method ?? '', url: request.url ?? '', closed })
  handler(request, response)
})
const emptyListing =
  '<?xml version="1.0" encoding="UTF-8"?><ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">' +
  '<Name>test-bucket</Name><IsTruncated>false</IsTruncated></ListVersionsResult>'
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function photo() {
  return sharp({
    create: { width: 60, height: 60, channels: 3, background: { r: 0, g: 90, b: 0 } },
  })
    .png()
    .toBuffer()
}

function serveListing(response: ServerResponse) {
  response.writeHead(200, { 'content-type': 'application/xml' })
  response.end(emptyListing)
}

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  storage.client = new S3Client({
    region: 'us-east-1',
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    forcePathStyle: true,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
    maxAttempts: 10,
  })
})
afterAll(async () => {
  ;(storage.client as S3Client).destroy()
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})
beforeEach(() => {
  configureInstagramTestEnv()
  received.length = 0
})
afterEach(() => vi.unstubAllEnvs())

describe('Real SDK cancellation of Instagram storage requests', () => {
  it('closes a hanging deletion request when the step budget ends', async () => {
    handler = () => undefined
    const startedAt = Date.now()

    await expect(
      new S3InstagramMedia().removePrefix('instagram/tenant-a/job/', Date.now() + 300),
    ).rejects.toThrow()

    expect(Date.now() - startedAt).toBeLessThan(2_000)
    expect(received).toHaveLength(1)
    await received[0].closed
  })

  it('stops the SDK retries at the deadline and sends nothing afterwards', async () => {
    handler = (_request, response) => {
      setTimeout(() => {
        response.writeHead(500, { 'content-type': 'application/xml' })
        response.end('<Error><Code>InternalError</Code><Message>retry</Message></Error>')
      }, 40)
    }
    const startedAt = Date.now()

    await expect(
      new S3InstagramMedia().removePrefix('instagram/tenant-a/job/', Date.now() + 600),
    ).rejects.toThrow()

    expect(Date.now() - startedAt).toBeLessThan(2_000)
    const sent = received.length
    expect(sent).toBeGreaterThan(1)
    await wait(800)
    expect(received).toHaveLength(sent)
    await Promise.all(received.map(({ closed }) => closed))
  })

  it('aborts an upload that outlives its timeout and removes its own run folder', async () => {
    const original = await photo()
    handler = (request, response) => {
      if (request.method === 'GET' && request.url?.includes('versions'))
        return serveListing(response)
      if (request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'image/png', 'content-length': original.length })
        return response.end(original)
      }
      request.resume()
    }
    const startedAt = Date.now()

    await expect(
      new S3InstagramMedia(300).prepare('tenant-a', 'job', [
        '/api/properties/media/properties/tenant-a/one.png',
      ]),
    ).rejects.toThrow()

    expect(Date.now() - startedAt).toBeLessThan(3_000)
    const upload = received.find(({ method }) => method === 'PUT')
    expect(upload?.url).toMatch(/^\/test-bucket\/instagram\/tenant-a\/job\/[0-9a-f-]{36}\/0\.jpg/)
    await upload?.closed
    const listing = received.find(({ url }) => url.includes('versions'))
    expect(decodeURIComponent(listing?.url ?? '')).toContain(
      `prefix=${upload?.url.split('/').slice(2, 6).join('/')}/`,
    )
  })

  it('closes a source download that stalls in the middle of the body', async () => {
    const original = await photo()
    handler = (_request, response) => {
      response.writeHead(200, { 'content-type': 'image/png', 'content-length': original.length })
      response.write(original.subarray(0, 10))
    }
    const startedAt = Date.now()

    await expect(
      new S3InstagramMedia(300).prepare('tenant-a', 'job', [
        '/api/properties/media/properties/tenant-a/one.png',
      ]),
    ).rejects.toThrow()

    expect(Date.now() - startedAt).toBeLessThan(3_000)
    expect(received.map(({ method }) => method)).toEqual(['GET'])
    await received[0].closed
  })
})
