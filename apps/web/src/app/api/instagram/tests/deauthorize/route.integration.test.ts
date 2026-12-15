import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import {
  metaCallbackBody,
  metaSignedRequest,
} from '@server/instagram/tests/fixtures/meta-signed-request'
import { POST } from '../../deauthorize/route'

vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => ({ send: vi.fn().mockResolvedValue({}) }),
  getUploadsBucketName: () => 'test-bucket',
  shouldUseLocalUploadsStorage: () => false,
}))

const metaUsers: string[] = []

function metaUser() {
  const id = `meta-user-${randomUUID()}`
  metaUsers.push(id)
  return id
}

function deauthorizeCallback(body: BodyInit, contentType = 'application/x-www-form-urlencoded') {
  return new NextRequest('https://ketris.example/api/instagram/deauthorize', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  })
}

function deletionRequests(oauthUserId: string) {
  return prisma.instagramDeletionRequest.findMany({ where: { oauthUserId } })
}

beforeEach(() => configureInstagramTestEnv())
afterEach(() => vi.unstubAllEnvs())
afterAll(async () => {
  await prisma.instagramDeletionRequest.deleteMany({ where: { oauthUserId: { in: metaUsers } } })
})

describe('POST /api/instagram/deauthorize', () => {
  it('records the deletion of the Meta user data', async () => {
    const userId = metaUser()
    const response = await POST(
      deauthorizeCallback(metaCallbackBody(metaSignedRequest({ userId }))),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ success: true })
    expect(await deletionRequests(userId)).toHaveLength(1)
  })

  it('answers 400 without recording anything when the body is not a form', async () => {
    const userId = metaUser()
    for (const request of [
      deauthorizeCallback(
        JSON.stringify({ signed_request: metaSignedRequest({ userId }) }),
        'application/json',
      ),
      deauthorizeCallback('--broken', 'multipart/form-data'),
    ]) {
      const response = await POST(request)
      expect(response.status).toBe(400)
      expect((await response.json()).error.code).toBe('INSTAGRAM_INVALID_REQUEST')
    }
    expect(await deletionRequests(userId)).toEqual([])
  })

  it('answers 401 without recording anything for a forged, stale or missing signature', async () => {
    const userId = metaUser()
    for (const signedRequest of [
      metaSignedRequest({ userId, secret: 'forged-secret' }),
      metaSignedRequest({ userId, issuedAt: Math.floor(Date.now() / 1000) - 86400 - 60 }),
      '',
    ]) {
      const response = await POST(deauthorizeCallback(metaCallbackBody(signedRequest)))
      expect(response.status).toBe(401)
      expect((await response.json()).error.code).toBe('INSTAGRAM_INVALID_SIGNATURE')
    }
    expect(await deletionRequests(userId)).toEqual([])
  })

  it('answers 503 while the integration is not configured', async () => {
    const userId = metaUser()
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')
    const response = await POST(
      deauthorizeCallback(metaCallbackBody(metaSignedRequest({ userId }))),
    )
    expect(response.status).toBe(503)
    expect(await deletionRequests(userId)).toEqual([])
  })
})
